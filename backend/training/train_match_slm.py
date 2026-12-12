"""
Matchust-SLM (Reciprocal Multi-Head Cross-Encoder) GPU Training Blueprint
=========================================================================
Trains a lightweight ~568M parameter bilateral compatibility small model on top of
`BAAI/bge-reranker-v2-m3` using soft labels distilled from an offline Teacher Multi-Agent
expectation-alignment sandbox (`HUST-CoMatch-8K.jsonl`).

Usage on GPU server:
    pip install torch transformers datasets accelerate
    python train_match_slm.py --data_path ./HUST-CoMatch-8K.jsonl --output_dir ./checkpoints/matchust-slm
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Dict

try:
    import torch
    import torch.nn as nn
    from torch.utils.data import DataLoader, Dataset
    from transformers import AutoModel, AutoTokenizer
except ImportError:
    torch = None  # Allows reading/inspecting script without GPU torch installed locally


RELATION_LABELS = {
    "异质技能互补": 0,
    "同频水平对等": 1,
    "老带新适配": 2,
    "轻量兴趣同好": 3,
    "存在预期冲突": 4,
}


def serialize_asymmetric_pair(sample: Dict) -> str:
    """Asymmetric Seek-Offer serialization enabling token-level cross-attention."""
    return (
        f"[SCENE: {sample['scene']}] "
        f"[A_OFFER: {', '.join(sample['a_offer'])}] "
        f"[A_SEEK: {', '.join(sample['a_seek'])}] "
        f"[A_STYLE: {sample['a_commit']} / {sample['a_social']}] "
        f"</s> "
        f"[B_OFFER: {', '.join(sample['b_offer'])}] "
        f"[B_SEEK: {', '.join(sample['b_seek'])}] "
        f"[B_STYLE: {sample['b_commit']} / {sample['b_social']}]"
    )


if torch is not None:

    class MultiHeadReciprocalSLM(nn.Module):
        """
        Predicts 3 continuous bilateral compatibility scores + 5-way relation attribution:
          - p_a_to_b: P(A is satisfied with B)
          - p_b_to_a: P(B is satisfied with A)
          - p_harmony: P(low boundary/commitment friction)
          - rel_logits: relation taxonomy (complementary vs homophilous vs conflict)
        """

        def __init__(self, backbone_name: str = "BAAI/bge-reranker-v2-m3") -> None:
            super().__init__()
            self.encoder = AutoModel.from_pretrained(backbone_name)
            hidden = self.encoder.config.hidden_size
            self.score_head = nn.Sequential(
                nn.Dropout(0.1),
                nn.Linear(hidden, 256),
                nn.GELU(),
                nn.Linear(256, 3),  # [p_a_to_b, p_b_to_a, p_harmony]
            )
            self.relation_head = nn.Linear(hidden, len(RELATION_LABELS))

        def forward(self, input_ids: torch.Tensor, attention_mask: torch.Tensor) -> Dict[str, torch.Tensor]:
            out = self.encoder(input_ids=input_ids, attention_mask=attention_mask)
            cls = out.last_hidden_state[:, 0]
            probs = torch.sigmoid(self.score_head(cls))
            rel_logits = self.relation_head(cls)
            return {
                "p_a_to_b": probs[:, 0],
                "p_b_to_a": probs[:, 1],
                "p_harmony": probs[:, 2],
                "rel_logits": rel_logits,
            }

    class CoMatchDataset(Dataset):
        def __init__(self, path: str, tokenizer, max_len: int = 256) -> None:
            with open(path, "r", encoding="utf-8") as f:
                self.rows = [json.loads(line) for line in f if line.strip()]
            self.tokenizer = tokenizer
            self.max_len = max_len

        def __len__(self) -> int:
            return len(self.rows)

        def __getitem__(self, idx: int) -> Dict[str, torch.Tensor]:
            row = self.rows[idx]
            enc = self.tokenizer(
                serialize_asymmetric_pair(row),
                truncation=True,
                max_length=self.max_len,
                padding="max_length",
                return_tensors="pt",
            )
            return {
                "input_ids": enc["input_ids"].squeeze(0),
                "attention_mask": enc["attention_mask"].squeeze(0),
                "y_scores": torch.tensor(
                    [row["p_a_to_b"], row["p_b_to_a"], row["p_harmony"]], dtype=torch.float32
                ),
                "y_rel": torch.tensor(RELATION_LABELS.get(row["relation_type"], 4), dtype=torch.long),
            }


def main() -> None:
    parser = argparse.ArgumentParser(description="Train Matchust Reciprocal Cross-Encoder SLM")
    parser.add_argument("--backbone", default="BAAI/bge-reranker-v2-m3")
    parser.add_argument("--data_path", required=True)
    parser.add_argument("--output_dir", default="./checkpoints/matchust-slm")
    parser.add_argument("--epochs", type=int, default=4)
    parser.add_argument("--batch_size", type=int, default=32)
    parser.add_argument("--lr", type=float, default=2e-5)
    args = parser.parse_args()

    if torch is None:
        raise RuntimeError("Please run this script in a PyTorch + Transformers GPU environment.")

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    tokenizer = AutoTokenizer.from_pretrained(args.backbone)
    ds = CoMatchDataset(args.data_path, tokenizer)
    if not len(ds):
        parser.error("--data_path must contain at least one labeled training example")
    loader = DataLoader(ds, batch_size=args.batch_size, shuffle=True)
    checkpoint = Path(f"{args.output_dir}.pt")
    checkpoint.parent.mkdir(parents=True, exist_ok=True)

    model = MultiHeadReciprocalSLM(args.backbone).to(device)
    optimizer = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=0.01)
    bce = nn.BCELoss()
    ce = nn.CrossEntropyLoss()

    model.train()
    for epoch in range(args.epochs):
        total_loss = 0.0
        for batch in loader:
            optimizer.zero_grad()
            out = model(batch["input_ids"].to(device), batch["attention_mask"].to(device))
            y_s = batch["y_scores"].to(device)
            y_r = batch["y_rel"].to(device)
            loss_scores = (
                bce(out["p_a_to_b"], y_s[:, 0])
                + bce(out["p_b_to_a"], y_s[:, 1])
                + bce(out["p_harmony"], y_s[:, 2])
            )
            loss_rel = ce(out["rel_logits"], y_r)
            loss = loss_scores + 0.35 * loss_rel
            loss.backward()
            optimizer.step()
            total_loss += float(loss.item())
        print(f"Epoch {epoch + 1}/{args.epochs} | Loss: {total_loss / max(1, len(loader)):.4f}")

    torch.save(model.state_dict(), checkpoint)
    print(f"Saved Matchust-SLM checkpoint to {checkpoint}")


if __name__ == "__main__":
    main()

"""
Matchust Offline Multi-Agent Synthetic Data Generator (HUST-CoMatch-8K)
=======================================================================
Uses any OpenAI-compatible Teacher LLM endpoint (`LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL`)
to concurrently simulate multi-turn expectation-alignment dialogues across HUST's 4 campus scenes
(Team, Badminton, Quiet Study, Casual) and emit soft bilateral distillation labels for
`train_match_slm.py`.

Usage:
    export LLM_BASE_URL="https://api.openai.com/v1"
    export LLM_API_KEY="sk-..."
    export LLM_MODEL="gpt-4o-mini"
    python generate_synthetic_data.py --num_pairs 2000 --concurrency 16 --output ./HUST-CoMatch-8K.jsonl
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import random
from typing import Dict, List

import httpx

SCENES = ["team", "badminton", "study", "casual"]

ROLE_POOL = {
    "team": [
        (["后端开发", "Python", "AI模型"], ["前端React", "UI设计"]),
        (["前端React", "TypeScript", "Next.js"], ["后端开发", "AI模型"]),
        (["UI设计", "Figma", "交互动效"], ["后端开发", "前端React"]),
        (["产品经理", "PPT路演", "调研"], ["全栈开发", "AI模型"]),
        (["嵌入式硬件", "数学建模", "LaTeX"], ["Python", "算法工程"]),
    ],
    "badminton": [
        (["羽毛球新手", "养生出汗"], ["羽毛球新手", "脾气好不嫌弃"]),
        (["羽毛球老带新", "高远球陪练"], ["羽毛球新手", "准时不鸽"]),
        (["羽球高阶竞技", "暴汗对抗"], ["羽球高阶竞技", "中羽4级以上"]),
    ],
    "study": [
        (["信号与系统", "静音自习"], ["静音自习", "不闲聊"]),
        (["计算机网络", "1037wiki真题"], ["静音自习", "互相监督"]),
        (["微积分与概率论", "边学边聊"], ["边学边聊", "互相讲题"]),
    ],
    "casual": [
        (["拼饭AA", "不尬聊"], ["拼饭AA", "事完即散"]),
        (["喻家山徒步", "校园摄影"], ["喻家山徒步", "好相处"]),
        (["独立开发", "咖啡闲聊"], ["AI产品交流", "同好交流"]),
    ],
}

COMMITMENTS = ["佛系体验", "适度认真", "认真投入", "冲奖爆肝"]
SOCIALS = ["静音免聊", "偏I安静高效", "适度交流", "偏E活跃"]

TEACHER_PROMPT = """你是一位资深的双边社交匹配与高校组队评审专家。
请模拟以下两位华中科技大学学生在「{scene}」场景下的预期对齐沟通，并给出客观的连续概率评分（0.00~1.00）。

同学 A：擅长/提供={a_offer}；寻找={a_seek}；投入度={a_commit}；社交边界={a_social}
同学 B：擅长/提供={b_offer}；寻找={b_seek}；投入度={b_commit}；社交边界={b_social}

注意判断：
1. 组队场景强调技能互补（同角色撞车应打低分），运动场景警惕新手与高阶竞技断层，自习场景警惕静音党与话痨冲突；
2. 投入度差距 >= 2 级（如冲奖爆肝 vs 佛系体验）应显著拉低 p_harmony。

请严格只输出一行 JSON：
{{"p_a_to_b": 0.00, "p_b_to_a": 0.00, "p_harmony": 0.00, "relation_type": "异质技能互补|同频水平对等|老带新适配|轻量兴趣同好|存在预期冲突"}}
"""


def sample_pair(rng: random.Random) -> Dict:
    scene = rng.choice(SCENES)
    a_offer, a_seek = rng.choice(ROLE_POOL[scene])
    b_offer, b_seek = rng.choice(ROLE_POOL[scene])
    return {
        "scene": scene,
        "a_offer": a_offer,
        "a_seek": a_seek,
        "a_commit": rng.choice(COMMITMENTS),
        "a_social": rng.choice(SOCIALS),
        "b_offer": b_offer,
        "b_seek": b_seek,
        "b_commit": rng.choice(COMMITMENTS),
        "b_social": rng.choice(SOCIALS),
    }


async def label_one(
    client: httpx.AsyncClient,
    sem: asyncio.Semaphore,
    base_url: str,
    api_key: str,
    model: str,
    pair: Dict,
) -> Dict | None:
    prompt = TEACHER_PROMPT.format(**pair)
    async with sem:
        try:
            resp = await client.post(
                f"{base_url.rstrip('/')}/chat/completions",
                headers={"Authorization": f"Bearer {api_key}"},
                json={
                    "model": model,
                    "messages": [{"role": "user", "content": prompt}],
                    "temperature": 0.2,
                    "response_format": {"type": "json_object"},
                },
            )
            if resp.status_code != 200:
                return None
            raw = resp.json()["choices"][0]["message"]["content"]
            parsed = json.loads(raw)
            return {
                **pair,
                "p_a_to_b": float(parsed["p_a_to_b"]),
                "p_b_to_a": float(parsed["p_b_to_a"]),
                "p_harmony": float(parsed["p_harmony"]),
                "relation_type": str(parsed["relation_type"]),
            }
        except Exception:
            return None


async def run(num_pairs: int, concurrency: int, output: str, seed: int) -> None:
    base_url = os.getenv("LLM_BASE_URL", "").strip()
    api_key = os.getenv("LLM_API_KEY", "").strip()
    model = os.getenv("LLM_MODEL", "gpt-4o-mini").strip()
    if not base_url or not api_key:
        raise RuntimeError("Please set LLM_BASE_URL and LLM_API_KEY environment variables.")

    rng = random.Random(seed)
    pairs = [sample_pair(rng) for _ in range(num_pairs)]
    sem = asyncio.Semaphore(concurrency)

    async with httpx.AsyncClient(timeout=30.0) as client:
        tasks = [label_one(client, sem, base_url, api_key, model, p) for p in pairs]
        rows: List[Dict] = []
        for coro in asyncio.as_completed(tasks):
            res = await coro
            if res:
                rows.append(res)
                if len(rows) % 100 == 0:
                    print(f"Generated {len(rows)}/{num_pairs} distillation pairs...")

    with open(output, "w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    print(f"Done! Saved {len(rows)} labeled pairs to {output}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--num_pairs", type=int, default=1000)
    ap.add_argument("--concurrency", type=int, default=12)
    ap.add_argument("--output", default="./HUST-CoMatch-8K.jsonl")
    ap.add_argument("--seed", type=int, default=1037)
    args = ap.parse_args()
    asyncio.run(run(args.num_pairs, args.concurrency, args.output, args.seed))

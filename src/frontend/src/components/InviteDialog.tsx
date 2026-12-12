import { useState } from 'react';
import { Button } from './ui/Button';
import { Modal } from './ui/Modal';

export interface InviteTarget {
  alias: string;
  live: boolean;
  slotLabel: string;
  location: string;
  defaultMessage: string;
}

interface InviteDialogProps {
  target: InviteTarget | null;
  submitting: boolean;
  error?: string | null;
  onClose: () => void;
  onSubmit: (message: string) => void;
}

/** 发起约定的确认弹窗：开场白可改，确认后才生成行程卡。 */
export function InviteDialog(props: InviteDialogProps) {
  const { target } = props;
  if (!target) return null;
  // 每次打开都用新的 key 挂载，输入框从默认文案重新开始
  return <InviteDialogBody key={`${target.alias}|${target.defaultMessage}`} {...props} target={target} />;
}

function InviteDialogBody({ target, submitting, error, onClose, onSubmit }: InviteDialogProps & { target: InviteTarget }) {
  const [note, setNote] = useState(target.defaultMessage);

  return (
    <Modal
      open
      onClose={onClose}
      title="发起约定"
      subtitle={`与 ${target.alias} · ${target.slotLabel} · ${target.location}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            取消
          </Button>
          <Button onClick={() => onSubmit(note)} disabled={submitting || !note.trim()}>
            {submitting ? '发送中…' : target.live ? '发送邀请' : '生成演示行程卡'}
          </Button>
        </>
      }
    >
      <label className="block text-[12px] text-ink-2 mb-1.5" htmlFor="invite-note">
        开场招呼（可修改）
      </label>
      <textarea
        id="invite-note"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        rows={3}
        className="w-full rounded-lg border border-line px-3 py-2 text-[14px] leading-relaxed text-ink focus:outline-none focus:border-ink"
      />
      <p className="mt-3 text-[12px] text-ink-3 leading-relaxed">
        {target.live ? '对方接受后，你们就可以在「我的约定」里聊天、查看碰面暗号。' : '当前约定用于演示，聊天中的搭子回复由系统模拟。'}
      </p>
      {error && <p className="mt-2 text-[12px] text-danger break-all">发送失败：{error}</p>}
    </Modal>
  );
}

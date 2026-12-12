import { useEffect, useState } from 'react';
import { LaptopMinimal } from 'lucide-react';
import { community, endSession } from '../api';
import { Button } from './ui/Button';

export function DeviceLogin({ registered }: { registered: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const [code, setCode] = useState('');
  const [issued, setIssued] = useState<{code: string; expires: number} | null>(null);
  const [count, setCount] = useState<number>();
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!issued) return;
    const timer = window.setTimeout(() => setIssued(null), issued.expires * 1000 - Date.now());
    return () => window.clearTimeout(timer);
  }, [issued]);
  useEffect(() => {
    if (!expanded || !registered) return;
    let active = true;
    const check = () => community.devices().then(res => {
      if (!active) return;
      setCount(res.count);
      if (issued && !res.pairing) { setIssued(null); setNotice('登录码已使用或失效'); }
    }).catch(() => {});
    void check();
    const timer = window.setInterval(check, 10000);
    return () => { active = false; window.clearInterval(timer); };
  }, [expanded, registered, issued]);

  async function act(action: string) {
    setBusy(true);
    setNotice('');
    try {
      if (action === 'login') await community.login(code.trim());
      else if (action === 'code') setIssued(await community.code());
      else {
        await community.revoke(action);
        setIssued(null);
        if (action === 'logout') endSession();
        if (action === 'revoke-others') { setCount(1); setNotice('其他设备已退出'); }
      }
    } catch (e) { setNotice(e instanceof Error ? e.message : '请重试'); }
    finally { setBusy(false); }
  }
  return (
    <div className="rounded-xl bg-canvas p-3.5 text-[13px]">
      <button className="flex w-full items-center gap-2 font-medium" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        <LaptopMinimal className="size-4 text-brand" />{registered ? '跨设备登录与管理' : '已有名片？登录旧账号'}
        <span className="ml-auto text-xs text-brand">{expanded ? '收起' : '展开'}</span>
      </button>
      {expanded && <fieldset disabled={busy} className="mt-3 min-w-0 space-y-3">
        {registered ? <>
          <p className="text-ink-2">{count && `已登录 ${count} 台设备。`}在新设备的「我的名片」中输入登录码。仅限本人使用，5 分钟内有效一次。</p>
          {issued && <output className="block select-all rounded-lg border border-line bg-surface p-3 text-center font-mono text-lg text-brand">{issued.code.match(/.{4}/g)?.join(' ')}</output>}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => act('code')}>{issued ? '重新生成' : '生成登录码'}</Button>
            {issued && <Button size="sm" variant="secondary" onClick={() => act('cancel')}>作废登录码</Button>}
            <Button size="sm" variant="ghost" onClick={() => act('logout')}>退出本机</Button>
            {(count ?? 0) > 1 && <Button size="sm" variant="ghost" onClick={() => act('revoke-others')}>退出其他设备</Button>}
          </div>
        </> : <>
          <p className="text-ink-2">在原设备打开「我的名片 → 跨设备登录与管理」，生成一次性登录码。</p>
          <input className="h-10 w-full rounded-lg border border-line bg-surface px-3 font-mono" aria-label="登录码" placeholder="输入 16 位登录码" value={code} autoComplete="one-time-code" maxLength={32} onChange={e => setCode(e.target.value)} />
          <Button size="sm" disabled={!code.trim()} onClick={() => act('login')}>登录此设备</Button>
        </>}
        {notice && <p role="status" className="text-ink-2">{notice}</p>}
      </fieldset>}
    </div>
  );
}

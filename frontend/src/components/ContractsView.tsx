import React, { useState } from 'react';
import { Bell, Check, Clock, MapPin } from 'lucide-react';
import { AvatarPortrait } from './AvatarPortrait';
import { CampusCoverArt } from './CampusCoverArt';
import { api } from '../api';
import type { ContractTicket } from '../types';

interface ContractsViewProps {
  contracts: ContractTicket[];
  onUpdateContract: (ticket: ContractTicket) => void;
  onGoDiscover: () => void;
}

const SCENE_NAME: Record<string, string> = {
  team: '比赛组队',
  badminton: '运动打球',
  study: '期末自习',
  casual: '日常轻搭',
};

export const ContractsView: React.FC<ContractsViewProps> = ({
  contracts,
  onUpdateContract,
  onGoDiscover,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});

  const handleSchedulePush = async (id: string) => {
    setBusyId(id);
    try {
      const res = await api.schedulePush(id);
      onUpdateContract(res.ticket);
      setNotes((m) => ({ ...m, [id]: res.message }));
    } catch (err) {
      setNotes((m) => ({ ...m, [id]: `发送失败：${String(err)}` }));
    } finally {
      setBusyId(null);
    }
  };

  const handleApplyBadminton = async (id: string) => {
    setBusyId(id);
    try {
      const res = await api.applyBadminton(id);
      onUpdateContract(res.ticket);
      setNotes((m) => ({ ...m, [id]: res.message }));
    } catch (err) {
      setNotes((m) => ({ ...m, [id]: `报名失败：${String(err)}` }));
    } finally {
      setBusyId(null);
    }
  };

  const handleArchive = async (id: string) => {
    setBusyId(id);
    try {
      const res = await api.archiveContract(id);
      onUpdateContract(res.ticket);
    } catch (err) {
      console.error(err);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 pt-8 pb-20 space-y-6">
      <div className="flex items-baseline justify-between">
        <div>
          <h1 className="text-[22px] font-bold tracking-[-0.02em] text-[#141517]">我的单次行程票夹</h1>
          <p className="text-[13.5px] text-[#7A7F87] mt-1">
            凭碰面口令轻装赴约，无需交换私人微信；活动结束后自动完结归档。
          </p>
        </div>
        {contracts.length > 0 && (
          <span className="text-[13px] text-[#8A8F98]">{contracts.length} 张票券</span>
        )}
      </div>

      {contracts.length === 0 ? (
        <div className="bg-white rounded-[26px] border border-[#E8E6E0] px-8 py-16 text-center space-y-4 shadow-2xs">
          <p className="text-[16px] font-semibold text-[#141517]">票夹里还没有待赴约的行程</p>
          <p className="text-[13.5px] text-[#8A8F98] max-w-sm mx-auto leading-relaxed">
            去「今日推荐」挑一位合拍的同学，或直接认领卡片上的空缺席位，即可签发一张单次行程票。
          </p>
          <div className="pt-2">
            <button
              onClick={onGoDiscover}
              className="px-6 py-2.5 rounded-full bg-[#141517] hover:bg-[#2A2C30] text-white text-[13.5px] font-medium transition-colors"
            >
              去翻看今日推荐
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {contracts.map((t) => {
            const archived = t.status === 'archived';
            const passPin = t.ticket_code.slice(-4);

            return (
              <div
                key={t.id}
                className={`relative bg-white rounded-[26px] border border-[#E4E1D8] overflow-hidden transition-all ${
                  archived
                    ? 'opacity-55 grayscale-[0.4]'
                    : 'shadow-[0_8px_26px_-8px_rgba(20,21,23,0.07)]'
                }`}
              >
                {/* Atmospheric Scene Banner */}
                <div className="relative">
                  <CampusCoverArt
                    scene={t.scene}
                    seed={t.partner_alias}
                    campus={t.partner_campus}
                    className="h-[74px] w-full"
                  />
                  <div className="absolute top-3.5 right-4 backdrop-blur-md bg-white/90 rounded-full px-3 py-0.5 text-[11.5px] font-semibold text-[#141517]">
                    {archived ? '已归档完结' : `${SCENE_NAME[t.scene] || '单次局'} · 待赴约`}
                  </div>
                </div>

                {/* Upper Pass Body */}
                <div className="px-6 pt-5 pb-5 space-y-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <AvatarPortrait seed={t.partner_alias} size="md" />
                      <div>
                        <h3 className="text-[17px] font-bold text-[#141517]">
                          与 {t.partner_alias} 的单次约定
                        </h3>
                        <p className="text-[12.5px] text-[#7A7F87]">
                          {t.partner_major} · {t.partner_campus.replace('公寓', '')}
                        </p>
                      </div>
                    </div>

                    {/* Thoughtful Real-Campus Meetup Passphrase! */}
                    <div className="text-right shrink-0 bg-[#F8F7F4] border border-[#EAE8E1] rounded-xl px-3 py-1.5">
                      <div className="text-[10.5px] text-[#8A8F98]">碰面暗号</div>
                      <div className="font-mono text-[15px] font-bold tracking-wider text-[#156A54]">
                        #{passPin}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-[#FAF9F6] border border-[#EFECE6] text-[13px]">
                    <div className="flex items-start gap-2">
                      <Clock className="w-4 h-4 text-[#8A8F98] mt-0.5 shrink-0" />
                      <div>
                        <div className="text-[11px] text-[#8A8F98]">约定时间</div>
                        <div className="font-medium text-[#141517]">{t.slot_label}</div>
                      </div>
                    </div>
                    <div className="flex items-start gap-2">
                      <MapPin className="w-4 h-4 text-[#8A8F98] mt-0.5 shrink-0" />
                      <div>
                        <div className="text-[11px] text-[#8A8F98]">碰面地点</div>
                        <div className="font-medium text-[#141517]">{t.location}</div>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {t.boundary_agreements.map((b) => (
                      <span
                        key={b}
                        className="px-2.5 py-0.5 rounded-full bg-[#F4F3EF] text-[#5F6368] text-[12px]"
                      >
                        {b}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Physical Perforated Tear Line with Semicircular Notches */}
                <div className="relative flex items-center">
                  <div className="w-5 h-5 rounded-full bg-[#F6F5F2] border border-[#E4E1D8] -ml-2.5 shrink-0" />
                  <div className="flex-1 border-t border-dashed border-[#DFDCD3]" />
                  <div className="w-5 h-5 rounded-full bg-[#F6F5F2] border border-[#E4E1D8] -mr-2.5 shrink-0" />
                </div>

                {/* Lower Pass Stub: Hustoday Reminder & Bingyan Actions */}
                <div className="px-6 py-4 bg-[#FCFBF9] space-y-3">
                  <p className="text-[12.5px] text-[#666B73] leading-relaxed">{t.icebreaker}</p>

                  {notes[t.id] && (
                    <div className="text-[12px] text-[#156A54] bg-[#ECF5F2] px-3.5 py-2 rounded-xl">
                      {notes[t.id]}
                    </div>
                  )}

                  {!archived && (
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          disabled={busyId === t.id}
                          onClick={() => handleSchedulePush(t.id)}
                          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[12.5px] font-medium transition-colors ${
                            t.push_scheduled
                              ? 'bg-[#ECF5F2] text-[#156A54]'
                              : 'bg-[#141517] hover:bg-[#2A2C30] text-white'
                          }`}
                        >
                          {t.push_scheduled ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>已设 Hustoday 手机准时提醒</span>
                            </>
                          ) : (
                            <>
                              <Bell className="w-3.5 h-3.5" />
                              <span>同步至 Hustoday 手机提醒</span>
                            </>
                          )}
                        </button>

                        {t.linked_resource && t.linked_resource.kind === 'badminton' && (
                          <button
                            disabled={t.badminton_applied || busyId === t.id}
                            onClick={() => handleApplyBadminton(t.id)}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[12.5px] font-medium border transition-colors ${
                              t.badminton_applied
                                ? 'bg-[#ECF5F2] border-transparent text-[#156A54]'
                                : 'bg-white border-[#E2DFD7] hover:border-[#141517] text-[#141517]'
                            }`}
                          >
                            {t.badminton_applied ? '已同报冰岩羽球场次' : '同报该场冰岩羽球'}
                          </button>
                        )}
                      </div>

                      <button
                        onClick={() => handleArchive(t.id)}
                        className="text-[12.5px] text-[#8A8F98] hover:text-[#141517] transition-colors"
                      >
                        事完归档
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

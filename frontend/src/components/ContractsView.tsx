import React, { useState } from 'react';
import { Bell, Check, Clock, MapPin } from 'lucide-react';
import { AvatarPortrait } from './AvatarPortrait';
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
    <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-8 pb-20 space-y-6">
      <div className="flex items-baseline justify-between">
        <div>
          <h1 className="text-[22px] font-bold tracking-[-0.02em] text-[#141517]">我的约定</h1>
          <p className="text-[13.5px] text-[#7A7F87] mt-1">
            所有约定均为单次合作或同行，活动结束后自动完结归档。
          </p>
        </div>
        {contracts.length > 0 && (
          <span className="text-[13px] text-[#8A8F98]">{contracts.length} 项记录</span>
        )}
      </div>

      {contracts.length === 0 ? (
        <div className="bg-white rounded-[24px] border border-[#E8E6E0] px-8 py-14 text-center space-y-4">
          <p className="text-[15px] font-medium text-[#141517]">暂时还没有待赴约的行程</p>
          <p className="text-[13.5px] text-[#8A8F98] max-w-sm mx-auto leading-relaxed">
            在「今日推荐」或「搭子广场」遇到节奏合拍的同学，打个招呼即可生成单次行程卡。
          </p>
          <div className="pt-2">
            <button
              onClick={onGoDiscover}
              className="px-5 py-2.5 rounded-full bg-[#141517] hover:bg-[#2A2C30] text-white text-[13.5px] font-medium transition-colors"
            >
              去看看今日推荐
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {contracts.map((t) => {
            const archived = t.status === 'archived';
            const dayHead = t.slot_label.slice(0, 2) || '本周';
            const timeTail = t.slot_label.slice(2).trim() || '约定时间';

            return (
              <div
                key={t.id}
                className={`bg-white rounded-[24px] border border-[#E8E6E0] p-6 transition-opacity ${
                  archived ? 'opacity-55' : 'shadow-[0_1px_6px_rgba(20,21,23,0.03)]'
                }`}
              >
                <div className="flex flex-col sm:flex-row gap-5 items-start">
                  {/* Left Luma-style Calendar Tile */}
                  <div className="w-16 h-16 rounded-2xl bg-[#F4F3EF] border border-[#EAE8E1] flex flex-col items-center justify-center shrink-0">
                    <span className="text-[11px] font-medium text-[#8A8F98]">
                      {SCENE_NAME[t.scene] || '单次局'}
                    </span>
                    <span className="text-[17px] font-bold text-[#141517] mt-0.5">{dayHead}</span>
                  </div>

                  {/* Center Event Details */}
                  <div className="flex-1 min-w-0 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <AvatarPortrait seed={t.partner_alias} size="sm" />
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-[16px] font-semibold text-[#141517]">
                              与 {t.partner_alias} 的约定
                            </h3>
                            <span
                              className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${
                                archived
                                  ? 'bg-[#F4F3EF] text-[#8A8F98]'
                                  : 'bg-[#ECF5F2] text-[#156A54]'
                              }`}
                            >
                              {archived ? '已归档' : '待赴约'}
                            </span>
                          </div>
                          <p className="text-[12.5px] text-[#7A7F87]">
                            {t.partner_major} · {t.partner_campus.replace('公寓', '')}
                          </p>
                        </div>
                      </div>

                      <span className="text-[12px] font-mono text-[#9AA0A6]">{t.ticket_code}</span>
                    </div>

                    <div className="flex flex-wrap gap-x-6 gap-y-1.5 text-[13.5px] text-[#4A4E54]">
                      <span className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-[#8A8F98]" />
                        {dayHead} {timeTail}
                      </span>
                      <span className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#8A8F98]" />
                        {t.location}
                      </span>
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

                    <p className="text-[13px] text-[#5F6368] leading-relaxed pt-1">
                      {t.icebreaker}
                    </p>

                    {notes[t.id] && (
                      <div className="text-[12.5px] text-[#156A54] bg-[#ECF5F2] px-3.5 py-2 rounded-xl">
                        {notes[t.id]}
                      </div>
                    )}

                    {/* Bottom Clean Action Row */}
                    {!archived && (
                      <div className="pt-3 border-t border-[#F2F0EA] flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            disabled={busyId === t.id}
                            onClick={() => handleSchedulePush(t.id)}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[12.5px] font-medium transition-colors ${
                              t.push_scheduled
                                ? 'bg-[#ECF5F2] text-[#156A54]'
                                : 'bg-[#141517] hover:bg-[#2A2C30] text-white'
                            }`}
                          >
                            {t.push_scheduled ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>已开启 Hustoday 准时提醒</span>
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
                              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[12.5px] font-medium border transition-colors ${
                                t.badminton_applied
                                  ? 'bg-[#ECF5F2] border-transparent text-[#156A54]'
                                  : 'bg-white border-[#E2DFD7] hover:border-[#141517] text-[#141517]'
                              }`}
                            >
                              {t.badminton_applied ? '已同步报名冰岩羽球场次' : '同报该场冰岩羽球'}
                            </button>
                          )}
                        </div>

                        <button
                          onClick={() => handleArchive(t.id)}
                          className="text-[12.5px] text-[#8A8F98] hover:text-[#141517] transition-colors"
                        >
                          结束并归档
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

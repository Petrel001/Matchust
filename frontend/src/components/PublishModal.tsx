import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Check, X } from 'lucide-react';
import { AvatarPortrait } from './AvatarPortrait';
import { api } from '../api';
import type {
  CampusZone,
  ContractTicket,
  MatchRecommendation,
  SceneType,
  UserIntent,
} from '../types';

interface PublishModalProps {
  open: boolean;
  onClose: () => void;
  defaultCampus: CampusZone;
  defaultFreeSlots: string[];
  userIntent: UserIntent;
  onPublished: () => void;
  onInstantContract: (ticket: ContractTicket) => void;
}

export const PublishModal: React.FC<PublishModalProps> = ({
  open,
  onClose,
  defaultCampus,
  defaultFreeSlots,
  userIntent,
  onPublished,
  onInstantContract,
}) => {
  const [alias, setAlias] = useState('东九写代码的同学');
  const [scene, setScene] = useState<SceneType>('team');
  const [campus, setCampus] = useState<CampusZone>(defaultCampus);
  const [major, setMajor] = useState('计算机学院');
  const [grade, setGrade] = useState('大三');
  const [headline, setHeadline] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Step 2: Instant Match results right after publishing!
  const [instantMatches, setInstantMatches] = useState<MatchRecommendation[] | null>(null);
  const [invitingId, setInvitingId] = useState<string | null>(null);

  const resetAndClose = () => {
    setInstantMatches(null);
    setHeadline('');
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!headline.trim()) return;
    setSubmitting(true);
    try {
      const res = await api.createPlazaPost({
        alias,
        scene,
        campus,
        major_group: major,
        grade,
        headline: headline.trim(),
        free_slots: defaultFreeSlots,
      });
      onPublished();
      setInstantMatches(res.instant_matches);
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickInvite = async (rec: MatchRecommendation) => {
    setInvitingId(rec.candidate.id);
    try {
      const ticket = await api.createContract({
        candidate_id: rec.candidate.id,
        user_intent: { ...userIntent, scene: rec.candidate.scene },
        slot_label: rec.recommended_slot_label,
        midpoint_location: rec.midpoint_location,
        overall_score: rec.overall_score,
        relation_type: rec.relation_type,
        initial_message: `刚发完需求系统立刻推荐了你！看到你也很合适，${rec.recommended_slot_label.split(' ')[0]}方便一起吗？`,
        linked_resource: rec.linked_resource,
      });
      setInstantMatches(null);
      setHeadline('');
      onInstantContract(ticket);
      onClose();
    } catch (err) {
      console.error(err);
    } finally {
      setInvitingId(null);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={resetAndClose}
          className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-[26px] max-w-md w-full p-6 shadow-xl border border-[#E8E6E0]"
          >
            {instantMatches ? (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#156A54] bg-[#ECF5F2] px-2.5 py-0.5 rounded-full">
                      <Check className="w-3.5 h-3.5" />
                      <span>已写入搭子广场</span>
                    </div>
                    <h2 className="text-[18px] font-bold text-[#141517]">
                      顺便为你秒配到 {instantMatches.length} 位合拍同学
                    </h2>
                    <p className="text-[12.5px] text-[#7A7F87]">
                      无需干等，可以直接向下面最契合的同学发个招呼：
                    </p>
                  </div>
                  <button
                    onClick={resetAndClose}
                    className="p-1.5 rounded-full text-[#8A8F98] hover:bg-[#F4F3EF]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-2.5">
                  {instantMatches.map((rec) => (
                    <div
                      key={rec.candidate.id}
                      className="p-3.5 rounded-2xl bg-[#FAF9F6] border border-[#EAE8E1] flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <AvatarPortrait seed={rec.candidate.id} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[13.5px] font-semibold text-[#141517] truncate">
                              {rec.candidate.alias}
                            </span>
                            <span className="text-[11.5px] font-bold text-[#156A54] shrink-0">
                              {Math.round(rec.overall_score * 100)}%
                            </span>
                          </div>
                          <div className="text-[11.5px] text-[#666B73] truncate">
                            {rec.relation_type} · {rec.recommended_slot_label.split(' ')[0]}
                          </div>
                        </div>
                      </div>

                      <button
                        disabled={invitingId === rec.candidate.id}
                        onClick={() => handleQuickInvite(rec)}
                        className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#141517] hover:bg-[#156A54] text-white text-[12px] font-medium transition-colors"
                      >
                        <span>{invitingId === rec.candidate.id ? '生成中' : '直接约'}</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>

                <button
                  onClick={resetAndClose}
                  className="w-full h-10 rounded-full border border-[#E2DFD7] text-[13.5px] font-medium text-[#4A4E54] hover:bg-[#F6F5F2]"
                >
                  回到搭子广场查看我的卡片
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-[17px] font-bold text-[#141517]">发布找搭子卡片</h2>
                  <button
                    type="button"
                    onClick={resetAndClose}
                    className="p-1.5 rounded-full text-[#8A8F98] hover:bg-[#F4F3EF]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      ['team', '比赛组队'],
                      ['badminton', '运动打球'],
                      ['study', '期末自习'],
                      ['casual', '日常轻搭'],
                    ] as [SceneType, string][]
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setScene(id)}
                      className={`py-2 rounded-xl text-[13px] transition-colors ${
                        scene === id
                          ? 'bg-[#141517] text-white font-medium'
                          : 'bg-[#F4F3EF] text-[#5F6368] hover:text-[#141517]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="space-y-1.5">
                  <label className="text-[12.5px] text-[#666B73] block">你想找什么样的搭子？</label>
                  <textarea
                    required
                    rows={3}
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    placeholder="例如：周四下午西体羽毛球新手局 3=1，出出汗打完各回各寝，不嫌弃失误..."
                    className="w-full rounded-2xl border border-[#E2DFD7] bg-[#FAF9F6] px-3.5 py-2.5 text-[14px] text-[#141517] leading-relaxed focus:outline-none focus:border-[#141517]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[12px] text-[#7A7F87] block mb-1">展示昵称（可匿名）</label>
                    <input
                      value={alias}
                      onChange={(e) => setAlias(e.target.value)}
                      className="w-full rounded-xl border border-[#E2DFD7] px-3 py-2 text-[13.5px]"
                    />
                  </div>
                  <div>
                    <label className="text-[12px] text-[#7A7F87] block mb-1">所在院系</label>
                    <input
                      value={major}
                      onChange={(e) => setMajor(e.target.value)}
                      className="w-full rounded-xl border border-[#E2DFD7] px-3 py-2 text-[13.5px]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[12px] text-[#7A7F87] block mb-1">所在校区</label>
                    <select
                      value={campus}
                      onChange={(e) => setCampus(e.target.value as CampusZone)}
                      className="w-full rounded-xl border border-[#E2DFD7] px-3 py-2 text-[13px] bg-white"
                    >
                      <option value="韵苑公寓（东校区）">韵苑（东校区）</option>
                      <option value="沁苑公寓（中校区）">沁苑（中校区）</option>
                      <option value="紫菘公寓（西校区）">紫菘（西校区）</option>
                      <option value="同济校区">同济校区</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[12px] text-[#7A7F87] block mb-1">年级</label>
                    <select
                      value={grade}
                      onChange={(e) => setGrade(e.target.value)}
                      className="w-full rounded-xl border border-[#E2DFD7] px-3 py-2 text-[13px] bg-white"
                    >
                      {['大一', '大二', '大三', '大四', '研一', '研二'].map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="pt-2 flex gap-2.5">
                  <button
                    type="button"
                    onClick={resetAndClose}
                    className="flex-1 h-11 rounded-full border border-[#E2DFD7] text-[14px] font-medium text-[#4A4E54]"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || !headline.trim()}
                    className="flex-1 h-11 rounded-full bg-[#141517] hover:bg-[#2A2C30] text-white text-[14px] font-medium disabled:opacity-50"
                  >
                    {submitting ? '发布并实时匹配中...' : '发布并秒配搭子'}
                  </button>
                </div>
              </form>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

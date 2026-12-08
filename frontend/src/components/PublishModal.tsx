import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { api } from '../api';
import type { CampusZone, SceneType } from '../types';

interface PublishModalProps {
  open: boolean;
  onClose: () => void;
  defaultCampus: CampusZone;
  defaultFreeSlots: string[];
  onPublished: () => void;
}

export const PublishModal: React.FC<PublishModalProps> = ({
  open,
  onClose,
  defaultCampus,
  defaultFreeSlots,
  onPublished,
}) => {
  const [alias, setAlias] = useState('东九写代码的同学');
  const [scene, setScene] = useState<SceneType>('team');
  const [campus, setCampus] = useState<CampusZone>(defaultCampus);
  const [major, setMajor] = useState('计算机学院');
  const [grade, setGrade] = useState('大三');
  const [headline, setHeadline] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!headline.trim()) return;
    setSubmitting(true);
    try {
      await api.createPlazaPost({
        alias,
        scene,
        campus,
        major_group: major,
        grade,
        headline: headline.trim(),
        free_slots: defaultFreeSlots,
      });
      setHeadline('');
      onPublished();
      onClose();
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-4"
        >
          <motion.form
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmit}
            className="bg-white rounded-[26px] max-w-md w-full p-6 shadow-xl border border-[#E8E6E0] space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[17px] font-bold text-[#141517]">发布找搭子卡片</h2>
              <button
                type="button"
                onClick={onClose}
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
                  value={`${major}`}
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
                onClick={onClose}
                className="flex-1 h-11 rounded-full border border-[#E2DFD7] text-[14px] font-medium text-[#4A4E54]"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={submitting || !headline.trim()}
                className="flex-1 h-11 rounded-full bg-[#141517] hover:bg-[#2A2C30] text-white text-[14px] font-medium disabled:opacity-50"
              >
                {submitting ? '发布中...' : '发布到搭子广场'}
              </button>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

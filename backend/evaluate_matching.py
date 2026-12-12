"""Reproducible text-only smoke benchmark. Synthetic cases, one expected partner per query."""
import math
import random
import statistics
import time

from app.matcher.slm_engine import parse_natural_intent, recommend_candidates
from app.schemas import CandidateProfile, SceneType, UserIntent

# Each scene shares a candidate pool. Neither side supplies tags.
CASES = {
    'team': [
        ('我会写 API，想找负责产品和演示的人', '我会路演和产品策划，缺后端同学'),
        ('我做视觉设计，想找人做交互页面', '我会前端，找 UI 搭档'),
        ('我会写微信小程序，想找懂服务器接口的人', '做 Django 和数据接口，缺前端'),
        ('我负责写歌词，想找人谱曲编伴奏', '我会作曲配乐，找填词的伙伴'),
        ('我做配音，找能剪短视频的人', '我会剪片子加字幕，找人给视频录旁白'),
        ('我能做三维建模，缺渲染灯光师', '我做灯光渲染，想找会建三维模型的'),
        ('我会做采访，想找会拍纪录片的', '我擅长摄像拍片，缺采访主持'),
        ('我写服务端，想找人写网页交互', '我负责 React 页面，缺 FastAPI 开发'),
    ],
    'study': [
        ('准备雅思写作，想互批英语作文', '雅思作文互相改错打分'),
        ('法考刑法刷题打卡', '准备司法考试一起做刑法题'),
        ('想一起复习有机化学的反应机理', '复习有机化学，研究反应方程式'),
        ('有没有备考雅思口语的同学', '一起练习雅思听力与口语'),
        ('准备法考，一起背民法条文', '司法考试民法背诵打卡'),
        ('备战数据结构期末，想刷二叉树', '求搭子复习树和图的遍历算法'),
        ('想练习素描和人体速写', '画室里一起画素描练线条'),
        ('准备日语能力考试，互相抽查单词', '一起打卡背日语词汇'),
    ],
    'badminton': [
        ('我会打羽毛球，想带新手练球', '我是羽毛球新手，想找陪练'),
        ('想找个竞技水平打羽毛球的，练扣杀', '羽毛球院队选手，想练高强度扣杀'),
        ('想去游泳馆练蛙泳', '游泳馆一起练自由泳换气'),
        ('周末想打乒乓球练发球', '找球友练乒乓球搓球和旋转'),
        ('找人去攀岩馆抱石', '室内攀岩挑战新路线'),
        ('想在健身房练深蹲硬拉', '健身房一起做力量训练'),
        ('求网球搭档练正手', '网球场练反手和发球'),
        ('骑公路车环东湖', '周末骑行绕湖一圈'),
    ],
    'casual': [
        ('去博物馆看青铜器文物展', '周六去博物馆看古代青铜展览'),
        ('约个喜剧电影，最近想笑一笑', '一起到影院看喜剧片'),
        ('周末去看画展吗', '去美术馆逛油画展览'),
        ('找人一起看脱口秀', '周六约个喜剧剧场看单口表演'),
        ('想去江边放风筝', '趁风大到江滩放纸鸢'),
        ('想去猫咖撸猫', '一起去摸小猫咪'),
        ('想组个桌游局玩卡牌', '来桌游店打牌玩狼人杀'),
        ('周末去看科幻电影', '约电影院看新上映的科幻片'),
    ],
}


# Separate paraphrases kept out of scoring-rule development. Same eight choices per scene.
PARAPHRASES = {
    'team': [(3, '我能填词，想找负责旋律创作的搭档'), (4, '我会用声音演角色，想找负责视频后期的人'),
             (6, '我擅长给三维场景塑造光影，缺人做模型'), (7, '我做记者，想请扛相机拍现场的搭档')],
    'study': [(1, '找人帮我挑雅思大作文的语法问题，我也可以帮改'), (3, '烷烃和芳香烃的反应怎么记？想一起学'),
              (6, '想一起刷图论和树结构的题目'), (8, '准备考 N2，找同学每天互相听写日文')],
    'badminton': [(3, '约个水里练泳姿的伙伴'), (5, '想去室内岩壁试试攀爬'),
                  (6, '有没有一起去撸铁练腿的同学'), (8, '有空骑单车绕东湖一周吗')],
    'casual': [(1, '周末去看一看古代的青铜器'), (3, '想约人欣赏画家的作品'),
               (6, '有没有人一起去猫店吸猫'), (7, '想凑几个人玩桌面游戏')],
}


def scale_pool():
    pool = []
    for i in range(1000):
        text = CASES['team'][i % 8][1] + f'，项目编号{i}'
        pool.append(CandidateProfile(id=str(i), avatar_seed=str(i), alias='Demo', avatar_color='#156A54',
                                     campus='沁苑公寓（中校区）', major_group='', grade='', is_sandbox=False,
                                     headline=text, free_slots=[], **parsed(SceneType.team, text)))
    return pool


def scale_test():
    pool = scale_pool()
    for i in range(5):
        intent = UserIntent(raw_query=f'我会作曲配乐，想找填词的朋友，活动{i}')
        stats, _ = recommend_candidates(intent, pool, rerank=False)
        print(f"1000 posts, trial {i + 1}, semantic pairs={stats['semantic_pairs']}, {stats['inference_total_ms']}ms")


def index_test():
    """Use a disposable database. Never index synthetic cases in the user's database."""
    import tempfile
    from pathlib import Path
    from unittest.mock import patch
    from app import db
    from app.matcher.local_models import ENCODER, model
    from app.matcher.post_cache import post_vectors
    from app.matcher.semantic import channels

    with tempfile.TemporaryDirectory() as temp, patch.object(db, 'DB_PATH', Path(temp) / 'bench.db'):
        db.init_db()
        pool = scale_pool()
        for post in pool:
            db.insert_candidate(post)
        started = time.perf_counter()
        encoder = model(ENCODER)
        if encoder is None:
            raise RuntimeError('Install the encoder before running this benchmark')
        post_vectors(encoder, pool, [channels(c, c.headline) for c in pool])
        print(f'Index build including model load: {(time.perf_counter()-started)*1000:.1f} ms')
        with db._conn() as conn:
            print('Cached posts, vector bytes:', tuple(conn.execute(
                'SELECT count(*),sum(length(vectors)) FROM post_vectors').fetchone()))
        encoder.cache.clear()
        times = []
        with patch.object(encoder, '_batch', wraps=encoder._batch) as infer:
            for i in range(20):
                intent = UserIntent(raw_query=f'我会作曲配乐，想找填词的朋友，活动{i}')
                started = time.perf_counter()
                stats, ranking = recommend_candidates(intent, pool, persist=True, limit=30, rerank=False)
                times.append((time.perf_counter()-started)*1000)
                assert len(ranking) == 30 and stats['semantic_pairs'] == len(pool)
            print('Encoded strings for 20 requests:', sum(len(call.args[0]) for call in infer.call_args_list))
        print(f'Indexed ranking median={statistics.median(times):.1f}ms p95={sorted(times)[18]:.1f}ms')


def parsed(scene, text):
    p = parse_natural_intent(text, scene)
    return p.model_dump(exclude={'extracted_summary'})


def evaluate(semantic, rerank, paraphrases=False):
    ranks, times, missed = [], [], []
    rng = random.Random(721)
    for name, examples in CASES.items():
        scene = SceneType(name)
        ids = list(range(len(examples)))
        rng.shuffle(ids)
        pool = [CandidateProfile(id=str(ids[i]), avatar_seed=str(i), alias='Demo', avatar_color='#156A54', campus='沁苑公寓（中校区）',
                                 major_group='', grade='', is_sandbox=False, headline=text, free_slots=[],
                                 **parsed(scene, text)) for i, (_, text) in enumerate(examples)]
        queries = PARAPHRASES[name] if paraphrases else [(i + 1, q) for i, (q, _) in enumerate(examples)]
        for expected, query in queries:
            i = expected - 1
            intent = UserIntent(raw_query=query, **parsed(scene, query))
            start = time.perf_counter()
            stats, results = recommend_candidates(intent, pool, semantic=semantic, rerank=rerank)
            times.append(1000 * (time.perf_counter() - start))
            if (semantic and not stats['semantic_pairs']) or (rerank and not stats['reranked_pairs']):
                raise RuntimeError('Install both models first with python install_models.py --reranker')
            position = next(j for j, r in enumerate(results, 1) if r.candidate.id == str(ids[i]))
            ranks.append(position)
            if position > 1:
                missed.append(f'{name}/{i + 1}')
    print(f'encoder={semantic} reranker={rerank} top1={ranks.count(1)}/{len(ranks)} '
          f'recall@3={statistics.mean(int(r <= 3) for r in ranks):.3f} '
          f'ndcg@3={statistics.mean(1 / math.log2(r+1) if r <= 3 else 0 for r in ranks):.3f} '
          f'median={statistics.median(times):.1f}ms misses={missed}')


if __name__ == '__main__':
    import sys
    if '--index' in sys.argv:
        index_test()
        sys.exit(0)
    if '--scale' in sys.argv:
        scale_test()
        sys.exit(0)
    for mode in [(False, False), (True, False), (True, True)]:
        evaluate(*mode)
    print('Repeated queries with warm caches')
    evaluate(True, False)
    evaluate(True, True)
    print('Separate paraphrases')
    for mode in [(False, False), (True, False), (True, True)]:
        evaluate(*mode, paraphrases=True)

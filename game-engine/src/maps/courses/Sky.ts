import { RoadBook } from '../Course'

export function sky(){
  const b=new RoadBook('sky',{
    id:'sky-ring',index:6,kind:'stunt',name:'天空之环',
    tagline:'云海之上，穿越轨道城与空中断桥',timeLimit:1200,maxFalls:12,
    rankS:370,rankA:540,rankB:810
  },278,9.6)
  b.zone('metropolis','未来天空城','AEROPOLIS')
    .road(344).road(246,60,12).road(160,0,18).cp()
    .structure('gallery','星港快线',224,32)
    .road(320,-84,22).road(204,24,-6).cp(100)
    .road(360,0,-10).road(280,-38,16).road(210,38,10)
  b.zone('islands','浮空群岛','CLOUD KEYS')
    .cp().structure('bridge','白翼天桥',460)
    .road(340,0,38).road(256,-58,13).road(220,58,-10)
    .cp(12).structure('bridge','风帆栈道',260,372,1)
    .fork(820,1,'群岛长弯','风帆捷径',112,23,28)
    .cp(52).road(176,42,-12).road(258,-42,-24).road(228,0,8)
  b.zone('orbit','巨型环形轨道','ORBITAL')
    .cp(60).road(236,0,4)
    // One climbing revolution around the central spire. The two decks cross at a 94 m separation.
    .structure('ring','天轴 · 轨道电梯',1440)
    .road(720,180,47).cp().road(720,180,47).cp(46)
    .road(360,0,15).road(260,-64,-18).road(210,64,-17)
  b.zone('rift','云层峡谷','CIRRUS RIFT')
    .cp(30).road(244,0,-30,8)
    .structure('tunnel','雾脊穿山隧道',392)
    .road(214,-52,-18,8).road(194,52,-13,8)
    .road(162,56,-9,7).cp(44).road(226,-82,14,6.7)
    .road(174,26,19,6.7).structure('bridge','云隙吊桥',326)
    .road(326,0,-38,6.5).cp(46)
    .road(210,-78,-11,7.4).road(180,86,5,7.4)
    .road(260,-42,24,8).road(234,34,13,8)
  b.zone('launch','空中断桥','AIR GAP')
    .cp(30).jump(322,18).road(562)
    .jump(238,22).road(460).cp(24)
    .jump(460,24,1,44,10).fork(840,-1,'环岛保险线','飞跃近道',126,17,10)
    .cp(46).road(212,58,-12).road(240,-58,-8)
    .jump(274,20).road(532)
  b.zone('stadium','天空竞技场','ZENITH')
    .cp(48).road(338,-75,16,10).road(188,0,12,10)
    .structure('gallery','云端看台',470)
    .road(344,104,-15,10).road(260,42,-16,10).cp(58)
    .road(354,-71,-10,11).road(476,0,0,11)
  return b.finish()
}

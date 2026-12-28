import { RoadBook } from '../Course'

export function bay(){
  const b=new RoadBook('bay',{
    id:'coast-rush',index:8,name:'海岸狂飙',kind:'highway',
    tagline:'从滨海大道穿过海底隧道，越过山顶回到灯塔广场',
    timeLimit:1200,maxFalls:8,rankS:360,rankA:514,rankB:790
  },9,10.8)

  b.zone('marina','滨海城市','MARINA DISTRICT')
    .cars(2,14520,110,[-2.65,2.65],119)
    .road(506,0,4).road(308,58,6).cp(12)
    .road(228,0,-4).road(312,-58,-4).road(270)
  b.zone('express','海滨高速','COAST EXPRESS')
    .cp(18).road(712,0,10).road(320,-42,9)
    .cp(34).fork(810,1,'观海大道','山腰快线',110,16,23)
    .cp(32).road(288,38,19)
  b.zone('cliffs','悬崖山路','SEA CLIFFS')
    .road(194,86,19,7.6).road(208,-107,27,7.6).road(176,54,20,7.6)
    .cp(20).structure('tunnel','穿岩隧道',364,56)
    .road(232,-61,13,7.6).road(244,48,-17,7.6)
    .road(196,-86,-22,7.4).road(234,124,-31,7.4)
    .cp(16).road(212,-80,-22,7.4).road(234,26,-19)
  b.zone('suspension','跨海大桥','STRAIT CROSSING')
    .structure('bridge','双湾大桥',1576,46)
    .road(500,0,21).cp(22).road(600,0,0).road(566,0,-25)
  b.zone('subsea','海底隧道','UNDERSEA LINK')
    .cp(12).structure('tunnel','海底隧道',1612,50)
    .road(490,0,-49).road(306,34,-10).cp(20)
    .road(254,-39,0).road(286,5,16).road(402,0,46)
  b.zone('docks','港口工业区','CONTAINER PORT')
    .road(476,0,4).cp(20).road(246,69,6).road(280,-69,-4)
    .road(410,0,19)
  b.zone('summit','山顶公路','CAPE HEIGHTS')
    .cp(24).road(216,77,35,8).road(194,-64,30,8)
    .road(228,92,39,8.2).road(246,-99,32,8.2)
    .cp(22).fork(816,-1,'山顶观景道','崖壁近道',116,18,-39)
    .cp(18).road(304,-64,-46,8.2).road(276,36,-44,8.2).road(328,32,-42,8.4)
  b.zone('promenade','灯塔广场','LIGHTHOUSE FINISH')
    .cp(10).road(254,42,-25).road(294,-42,-12).road(484,0,-2,12)
  return b.finish()
}

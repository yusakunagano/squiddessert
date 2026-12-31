// National teams. Countries are real, everybody in them is made up: the names only echo famous football, crests and shirts are our own.
import {team} from './teams2.js';
const W=0xf4f4f4,K=0x101010;
// Japan, man by man. look: hair 0 shaved .. 4 long, hc hair colour, be beard; fav: the feint he reaches for; x: qualities that differ from what his card suggests
const p=(n,l,num,pos,h,pace,shot,pass,def,tr,o={})=>({n,l,num,pos,h,pace,shot,pass,def,tr,tone:o.tone??6,cap:o.cap,look:{hair:o.hair??2,hairC:o.hc??0x0c0a09,curly:!!o.curly,beard:o.be??.05,boot:o.boot??0xf4f4f0},fav:o.fav,x:o.x});
const XI=[
 p('スズキオン','SUZUKION',1,'GK',190,60,30,78,87,'長い手足で隅まで届く',{tone:4,hair:1,curly:1,x:{jmp:90}}),
 p('ナカムーロ','NAKAMURO',13,'左WB',180,88,84,81,70,'内へ入って右足で巻く',{hair:2,hc:0x2a1c14,fav:'double',x:{dri:88,sta:93}}),
 p('イトーロキ','ITOROKI',21,'左CB',188,80,50,82,85,'左足の長いパス',{hair:1,x:{jmp:84}}),
 p('トミヤッス','TOMIYASSU',22,'右CB',187,83,52,80,88,'一対一で負けない',{hair:1,x:{jmp:89}}),
 p('ドウアーン','DOAHN',10,'右WB',172,85,86,83,66,'左足の強烈なシュート',{hair:3,hc:0xa8854a,be:.3,boot:0xe8481c,fav:'elastic',x:{dri:88,tec:90,sta:92,men:.10}}),
 p('イタクーラ','ITAKKURA',4,'中CB',188,77,54,82,87,'読みで奪って前へ運ぶ',{hair:2,x:{jmp:87}}),
 p('エンドール','ENDOHL',6,'守備的MF',178,72,66,83,88,'球際の強さ。チームの主将',{cap:1,hair:1,be:.6,x:{sta:95,men:.12}}),
 p('カマダーノ','KAMADANO',15,'攻撃的MF',184,76,80,87,74,'縦へ刺すパス',{hair:3,x:{tec:86}}),
 p('ミトマン','MITOMAN',7,'左シャドー',178,93,82,83,60,'触らせない細かいドリブル',{hair:2,boot:0x18b4e8,fav:'push',x:{dri:96,sta:88}}),
 p('ウエダン','UEDAN',9,'ストライカー',182,83,87,72,48,'高く跳ぶヘディング',{hair:1,boot:0xd6f01c,fav:'fake',x:{jmp:95,tec:85}}),
 p('クボタケーロ','KUBOTAKERO',20,'右シャドー',173,87,84,88,52,'左足で運び、左足で決める',{hair:2,hc:0x14100d,boot:0xe81c6a,fav:'elastic',x:{dri:94,tec:89}})];
const BENCH=[
 p('オオサコンド','OSAKONDO',12,'GK',188,54,28,72,82,'落ち着いた飛び出し',{hair:1,x:{jmp:84}}),
 p('ハヤカワン','HAYAKAWAN',23,'GK',187,55,26,74,81,'足元がうまい',{hair:2}),
 p('タニグッチ','TANIGUCCI',3,'CB',183,72,50,82,84,'声で最終ラインを動かす',{hair:1,x:{jmp:82}}),
 p('マチダーン','MACHIDAHN',16,'CB',190,79,46,78,83,'左利きの高い壁',{hair:1,x:{jmp:90}}),
 p('ワタナベツ','WATANABETSU',5,'CB',186,76,48,77,83,'空中戦と前への潰し',{hair:1,x:{jmp:88}}),
 p('セコーン','SEKOHN',26,'CB',185,79,46,79,82,'落ち着いた持ち出し',{hair:1,curly:1,tone:2}),
 p('スガワランド','SUGAWARAND',2,'右WB',179,85,72,81,78,'右からの速いクロス',{hair:2,x:{sta:92}}),
 p('ナガトーモン','NAGATOHMON',25,'左WB',170,80,62,74,79,'尽きない走力',{hair:0,x:{sta:97,men:.14}}),
 p('モリタヒーデ','MORITAHIDE',17,'MF',177,77,73,86,81,'奪って、すぐ前を向く',{hair:2,x:{sta:91}}),
 p('タナカオー','TANAKAOH',8,'MF',180,76,80,85,77,'二列目からの飛び出し',{hair:2,x:{sta:89}}),
 p('サノンカ','SANONKA',24,'MF',176,83,70,81,85,'どこまでも追いかける',{hair:1,x:{sta:96}}),
 p('イトージュンヤ','ITOJUNYA',14,'右ウイング',176,95,81,82,56,'右を一気に駆け上がる',{hair:2,fav:'push',x:{dri:89}}),
 p('ミナミーノ','MINAMEENO',18,'シャドー',174,84,84,81,60,'ゴール前へ滑り込む',{hair:2,hc:0x2a1c14,fav:'step',x:{tec:88,sta:91}}),
 p('マエダッシュ','MAEDASH',11,'FW',173,96,81,71,60,'止まらない前からの守備',{hair:0,boot:0xe8481c,fav:'push',x:{sta:98}}),
 p('オガワール','OGAWARL',19,'FW',186,79,85,70,45,'右足の一撃と高さ',{hair:1,fav:'fake',x:{jmp:91,tec:86}})];
const japan={lg:'nt',id:'jpn',nat:true,n:'日本',s:'JPN',power:87,form:'3-4-2-1',style:'ctr',press:'high',P:XI,bench:BENCH,gk:0x2f9a5c,flag:{t:'disc',bg:0xffffff,fg:0xbc002d},
 kit:{a:0x0a2a86,b:0x3f7fe0,n:0xffffff,no:0x081c5c,s:0x0a2a86,s2:0xd0142c,k:0x0a2a86,k2:0xffffff,p:'seigaiha',sp:'',c1:0xffffff,c2:0x0a1c5a,disc:0xbc002d,mono:'JP',glove:0xe8f040,trim:0xd0142c,seat:0x0a2a86},
 kit2:{a:0xf6f6f4,b:0xb9c6de,n:0x0a1c5a,no:0xf6f6f4,s:0xf6f6f4,s2:0xd0142c,k:0xf6f6f4,k2:0x0a1c5a,p:'seigaiha',sp:'',c1:0xffffff,c2:0x0a1c5a,disc:0xbc002d,mono:'JP',glove:0xe8f040,trim:0xd0142c}};
const nt=(id,n,s,power,kit,gk,flag,o,players)=>Object.assign(team('nt',id,n,s,power,{sp:'',...kit},gk,players),{nat:true,flag},o);
export const NATIONS=[japan,
 nt('bra','ブラジル','BRA',90,{a:0xf4d420,b:0x0a7a3a,n:0x0a7a3a,no:0xf4d420,s:0x1a3ca0,s2:W,k:W,k2:0x0a7a3a,trim:0x0a7a3a,p:'plain',c1:0x0a5a2a,c2:0xf4d420,mono:'BR'},0x30343a,{t:'rhomb'},{form:'4-2-3-1',style:'side',kit2:{a:0x1a3ca0,b:0xf4d420,n:W,no:0x1a3ca0,s:W,s2:0x1a3ca0,k:0x1a3ca0,k2:W,p:'plain',sp:'',c1:0x0a5a2a,c2:0xf4d420,mono:'BR',glove:0xf2f2f2}},
  '*アリソーン/ALISSOON/1/1,サントスド/SANTOSDO/6/3,*ガブリエロン/GABRIELON/3/3,*マルキーニョン/MARQUINHON/4/1,ミリタンゴ/MILITANGO/2/2,カゼミーラ/CASEMIRA/5/2,*ギマランエス/GUIMARANESS/8/1,クーニャン/CUNHAN/9/0,*ヴィニシアン/VINICIAN/7/4,ジョアンペド/JOAN PEDO/19/3,*エステヴォン/ESTEVONN/20/3'),
 nt('arg','アルゼンチン','ARG',91,{a:0xf6f8fa,b:0x74b4e4,n:K,no:0xf6f8fa,s:K,s2:0x74b4e4,k:W,k2:0x74b4e4,p:'stripes',c1:0x74b4e4,c2:0xe8c040,mono:'AR'},0x30a060,{t:'h',c:[0x74b4e4,W,0x74b4e4],sun:0xe8b020},{form:'4-4-2',style:'pos',kit2:{a:0x20284a,b:0x74b4e4,n:W,no:0x20284a,s:0x20284a,s2:0x74b4e4,k:0x20284a,k2:0x74b4e4,p:'fade',sp:'',c1:0x74b4e4,c2:0xe8c040,mono:'AR',glove:0xf2f2f2}},
  '*マルティネーズ/E. MARTINEZZ/23/0,タグリアフィーコ/TAGLIAFICCO/3/0,*リサンドーロ/LISANDOLO/6/1,*ロメーロス/ROMEROS/13/0,モリーノ/MOLINO/26/1,*エンソー/ENSO/24/0,デパウロ/DE PAULO/7/0,*マクアリスタ/MACALISTA/20/0,アルマーダン/ALMADAHN/11/1,*アルバレーズ/ALVAREZZ/9/0,*メッシーノ/MESSINO/10/0'),
 nt('fra','フランス','FRA',92,{a:0x1a2c78,b:0xd8202c,n:W,no:0x1a2c78,s:W,s2:0x1a2c78,k:0xd8202c,k2:W,trim:0xd8202c,p:'plain',c1:0x1a2c78,c2:0xe8c860,mono:'FR'},0xe8c820,{t:'v',c:[0x1a2c78,W,0xd8202c]},{form:'4-2-3-1',style:'ctr',kit2:{a:W,b:0x1a2c78,n:0x1a2c78,no:W,s:0x1a2c78,s2:W,k:W,k2:0x1a2c78,p:'pin',sp:'',c1:0x1a2c78,c2:0xe8c860,mono:'FR',glove:0xf2f2f2}},
  '*メニャーン/MAIGNANT/16/4,テオエル/T. HERNANDEL/22/1,*ウパメカーノフ/UPAMECANOV/4/5,*サリバーノ/SALIBANO/17/4,クンデロ/KOUNDERO/5/4,*チュアメロ/TCHOUAMELO/8/5,ラビヨーン/RABIOTTE/14/1,*オリーゼン/OLISEN/11/3,バルコーラ/BARCOLLA/12/4,*エムバッピョ/MBAPPYO/10/4,*デンベロ/DEMBELO/7/4'),
 nt('esp','スペイン','ESP',93,{a:0xc8142a,b:0xf0c020,n:0xf0c020,no:0x8a0a1a,s:0x14264e,s2:0xf0c020,k:0xc8142a,k2:0xf0c020,trim:0xf0c020,p:'plain',c1:0x14264e,c2:0xf0c020,mono:'ES'},0x50c090,{t:'h',c:[0xc8142a,0xf0c020,0xf0c020,0xc8142a]},{form:'4-3-3',style:'pos',press:'high',kit2:{a:0xf2ecd8,b:0xc8142a,n:0x8a0a1a,no:0xf2ecd8,s:0xf2ecd8,s2:0xc8142a,k:0xf2ecd8,k2:0xc8142a,p:'plain',sp:'',c1:0x14264e,c2:0xf0c020,mono:'ES',glove:0xf2f2f2}},
  '*ウナイシーモ/UNAI SIMO/23/0,*ククレーリャン/CUCURELLYAN/24/0,*クバルシオ/CUBARSIO/5/0,ルノルマンド/LE NORMANDO/3/0,ポーロン/PORRON/2/0,*ロドリゴス/RODRIGOS/16/0,ファビアーノ/FABIANO/8/0,*ペドリコ/PEDRICO/20/1,*ニコウィリアン/N. WILLIAN/17/4,オヤルサバーロ/OYARZABALO/21/0,*ヤマリーノ/YAMALINO/19/3'),
 nt('eng','イングランド','ENG',91,{a:W,b:0x14264e,n:0x14264e,no:W,s:0x14264e,s2:W,k:W,k2:0x14264e,trim:0xd0142c,p:'plain',c1:W,c2:0x14264e,mono:'EN'},0xe8d020,{t:'cross',bg:W,fg:0xd0142c},{form:'4-2-3-1',style:'side',kit2:{a:0xb8142a,b:W,n:W,no:0xb8142a,s:W,s2:0xb8142a,k:0xb8142a,k2:W,p:'plain',sp:'',c1:W,c2:0x14264e,mono:'EN',glove:0xf2f2f2}},
  '*ピックフォール/PICKFORL/1/0,オライリーン/O\'REILLEN/3/0,グエイーヒ/GUEHIHI/6/4,コンサーノ/KONSANO/5/4,ジェームズン/JAMESON/24/3,*ライスン/RICEN/4/0,アンダーソーン/E. ANDERSOHN/8/0,*ベリンガモ/BELLINGAMO/10/3,ラッシュフォール/RASHFORL/11/4,*ケイーン/KAINE/9/0,*サカーン/SAKAHN/7/4'),
 nt('ger','ドイツ','GER',89,{a:W,b:K,n:K,no:W,s:K,s2:W,k:W,k2:K,trim:0xe0b020,p:'center',c1:K,c2:0xe0b020,mono:'DE'},0x3a9ad0,{t:'h',c:[K,0xc8142a,0xf0c020]},{form:'4-2-3-1',style:'pos',press:'high',kit2:{a:0x1c4a3a,b:0x2c7a5a,n:W,no:0x1c4a3a,s:0x1c4a3a,s2:W,k:0x1c4a3a,k2:W,p:'hoops',sp:'',c1:K,c2:0xe0b020,mono:'DE',glove:0xf2f2f2}},
  'バウマーン/BAUMAHN/1/0,ラウムス/RAUMS/22/0,*シュロッターン/SCHLOTTERN/15/0,*ターフ/TAHF/4/4,*キミッヒェ/KIMMICHE/6/0,パブロビッチョ/PAVLOVICCIO/5/0,ゴレツカーン/GORETZKAHN/8/0,*ヴィルツェン/WIRTZEN/17/0,アデイェミン/ADEYEMIN/18/4,ヴォルテマーデン/WOLTEMADEN/11/0,*ムシアラン/MUSIALAN/10/3'),
 nt('ned','オランダ','NED',88,{a:0xf06a10,b:0x14264e,n:W,no:0xa04008,s:W,s2:0xf06a10,k:0xf06a10,k2:W,trim:0x14264e,p:'fade',c1:0xf06a10,c2:W,mono:'NL'},0x60c040,{t:'h',c:[0xb01c2c,W,0x1e4a94]},{form:'4-3-3',style:'pos',kit2:{a:0x14264e,b:0xf06a10,n:0xf06a10,no:0x14264e,s:0x14264e,s2:0xf06a10,k:0x14264e,k2:0xf06a10,p:'plain',sp:'',c1:0xf06a10,c2:W,mono:'NL',glove:0xf2f2f2}},
  'フェルブルッヘ/VERBRUGGEN/1/0,*ファンデヴェーン/VAN DE VEEHN/15/0,*ファンダイケ/VAN DIKE/4/3,ファンヘッケ/VAN HECKEN/6/0,ドゥンフリーゾ/DUMFRIEZO/22/4,*グラフェンベルク/GRAVENBERK/8/4,*デヨンゲ/DE JONGE/21/0,ラインダース/REIJNDERSON/14/1,*ガクポン/GAKPON/11/3,デパイーノ/DEPAINO/10/3,マレーンス/MALENS/18/4')];
const css=c=>'#'+c.toString(16).padStart(6,'0');
/** paints a flag, 3:2, on a canvas */
export function paintFlag(f,w=300,h=200){const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');const R=(x,y,a,b,k)=>{g.fillStyle=css(k);g.fillRect(x,y,a,b)},D=(x,y,r,k)=>{g.fillStyle=css(k);g.beginPath();g.arc(x,y,r,0,7);g.fill()};
  if(f.t==='disc'){R(0,0,w,h,f.bg);D(w/2,h/2,h*.3,f.fg)}else if(f.t==='v')f.c.forEach((k,i,a)=>R(i*w/a.length,0,w/a.length+1,h,k));else if(f.t==='h'){f.c.forEach((k,i,a)=>R(0,i*h/a.length,w,h/a.length+1,k));if(f.sun)D(w/2,h/2,h*.09,f.sun)}
  else if(f.t==='cross'){R(0,0,w,h,f.bg);R(w/2-h*.1,0,h*.2,h,f.fg);R(0,h*.4,w,h*.2,f.fg)}
  else if(f.t==='rhomb'){R(0,0,w,h,0x0a8a40);g.fillStyle='#f8d818';g.beginPath();g.moveTo(w*.08,h/2);g.lineTo(w/2,h*.11);g.lineTo(w*.92,h/2);g.lineTo(w/2,h*.89);g.fill();D(w/2,h/2,h*.24,0x14307a);g.strokeStyle='#fff';g.lineWidth=h*.04;g.beginPath();g.arc(w*.44,h*.86,h*.42,-1.85,-.72);g.stroke()}
  return c}

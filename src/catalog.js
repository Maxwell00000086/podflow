/* PODFLOW · Maxwell · MIT · U.S. apparel ideas, edition 2026-12. Editorial presets, no sales rankings.
   @ group | print fields | recommended layout | ink
   Chinese | English | concept A | concept B | editable sample for three lines */
(function(root){
'use strict'
const source=`
@球迷与球场|city,club,number|0|0
美式橄榄球|Game Day Football|老式缝线橄榄球与球门柱|头盔侧影穿过五码线|RIVER CITY,HAWKS,07
棒球看台|Baseball Bleachers|两根球棒交叉压住本垒板|棒球缝线绕城市天际线|BROOKFIELD,SLUGGERS,24
篮球街场|Street Hoops|户外铁网与落日篮筐|带长投影的俯视半场|EAST SIDE,HOOPS,03
冰球球迷|Ice Hockey|两根球杆围出冰面圆圈|冰刀刮痕与飞出球门的冰球|NORTH BAY,FROST,12
足球助威|Soccer Supporters|展开的球迷围巾与足球|角旗和看台波浪|WEST END,UNITED,10
匹克球社|Pickleball Club|两支镂空球拍与弹跳线路|复古球网和两枚落地球|BAYVIEW,DINK CLUB,02
@校园与社团|school,group,year|0|1
美式校队|Varsity Athletics|双月桂环托起跑道终点线|复古训练鞋和秒表|OAK HILL,ATHLETICS,EST. 1988
比赛日尾箱派对|Tailgate Saturday|敞开尾箱和折叠椅|小烤架烟雾变成飘扬三角旗|LAKE CITY,TAILGATE,SATURDAY
毕业班|Senior Class|抛向空中的毕业帽与流苏|卷轴和年鉴星标|NORTH RIDGE,SENIORS,CLASS OF 2027
校园乐队|Marching Band|行进鼓和交叉鼓槌|黄铜号与羽饰军帽|WEST PARK,BAND,2027
运动家长团|Sports Parents|加油手指和扩音筒|看台座椅上的保温杯和球帽|HOME FIELD,TEAM MOM,18
校友返校|Homecoming|返校花束与飘带|旧校园门廊和橡树|PINE VALLEY,ALUMNI,1996
@赛车与车库|town,shop,number|1|2
短道赛车|Stock Car Racing|椭圆赛道和双格旗|无品牌赛车侧身与速度残影|DUSTY OAK,SPEEDWAY,27
复古肌肉车|Muscle Car Garage|宽轮胎和引擎进气口|双圆车灯照亮公路|DETROIT,NIGHT SHIFT,1969
机车骑行|Motorcycle Ride|弯道上的公路巡航机车|飞翼活塞与山路|HIGH DESERT,ROAD CREW,62
越野四驱|Off Road 4x4|轮胎压过沙丘|越野车顶行李架和山脊线|RED ROCK,OFF ROAD,04
车库技师|Garage Mechanics|火花塞和交叉扳手|老式工具箱半开|EAST BAY,GARAGE,EST. 1978
泥地摩托|Motocross|扬起泥点的后轮|头盔护目镜映出跳台|CLAY HILL,MOTO,19
@乡村与西部|place,title,detail|2|3
牛仔竞技|Rodeo Nights|套索围住腾跃的马与骑手|马蹄铁下的荒漠日落|TEXAS,RODEO,FRIDAY NIGHTS
乡村音乐|Country Music|木吉他倚着旧货车|班卓琴与麦穗|NASHVILLE,HONKY TONK,LIVE TONIGHT
西部女孩|Cowgirl Western|镶星牛仔靴与蝴蝶结|流苏帽和绿松石花|WILD COUNTRY,COWGIRL,SOCIAL CLUB
牧场生活|Ranch Life|长角牛和木栅栏|风车掠过干草垛|CEDAR CREEK,RANCH,EST. 1974
沙漠公路|Desert Highway|巨柱仙人掌和落日|西南峡谷上空新月|ARIZONA,DESERT RUN,MILE 88
钓猎迷彩|Backwoods Camo|树林剪影内嵌鹿角|野鸭掠过芦苇滩|BACKWOODS,FIELD CLUB,DAWN PATROL
@户外与旅行|place,activity,detail|2|4
山地徒步|Mountain Hiking|日出下的双峰和松林|等高线围绕登山靴|BLUE RIDGE,TRAIL CREW,3200 FT
湖区垂钓|Bass Fishing|跃出水面的鲈鱼与涟漪|岸边钓竿与小船|LAKE OAK,BASS CLUB,CAST 01
房车露营|Camping RV|营火旁的铝壳拖车|帐篷和夜空银河|PINE LAKE,CAMP LIFE,EST. 2020
海岸冲浪|Surf Coast|两块冲浪板和棕榈树|长浪包裹落日|PACIFIC COAST,SURF CLUB,LOW TIDE
航海帆船|Sailing Club|单帆压过两道浪花|灯塔光束和罗盘|CAPE BAY,SAILING,CREW 06
跑步俱乐部|Run Club|鞋底纹路组成弯曲路线|晨光里的城市桥梁|AUSTIN,RUN CLUB,5K
@美国地方与节庆|place,headline,detail|0|0
独立日|Fourth of July|烟花和三颗星|星条丝带绕过野餐篮|USA,JULY 4,1776
故乡邮编|Hometown Pride|地标水塔和小镇街口|邮戳与经纬网格|OREGON,PORTLAND,97201
复古公路旅行|Americana Road Trip|老汽车旅馆霓虹牌|路边加油泵和地图折线|NEW MEXICO,ROAD TRIP,MILE 66
社区嘉年华|County Fair|摩天轮和棉花糖|集市灯串与游乐票根|OAK COUNTY,FAIR,2027
返乡感恩聚餐|Friendsgiving|烤派与秋叶|长桌和手写座位牌|GOOD COMPANY,FRIENDSGIVING,NOVEMBER
服役纪念|Veteran Heritage|无标识军靴与日出|鹰羽与折叠飘带|HOME TOWN,VETERAN,RETURNING HOME
@复古与音乐|series,title,detail|3|5
九十年代录像带|90s VHS Nostalgia|彩色录像带和扫描线|老式电视上的测试色条|ANALOG CLUB,REWIND,1994
千禧年|Y2K Chrome|液态铬星与轨道|透明翻盖手机和闪光|DIGITAL,AFTERGLOW,2001
摇滚现场|Indie Rock Tour|音箱墙与电吉他|失真麦克风和撕边票根|LIVE SHOW,STATIC,TOUR 97
黑胶唱片|Vinyl Collectors|唱针与同心纹路|唱片从纸套抽出一半|SIDE A,DEEP CUTS,33 RPM
滑板街头|Skate Streetwear|磨损滑板桥和轮组|碗池与高跳板影|AFTER SCHOOL,SKATE,DECK 08
七十年代复古|70s Psychedelic|粗线太阳与弯曲彩虹|雏菊和波浪棋盘格|SUNNY SIDE,GROOVE,1976
@网络幽默与爱好|tag,phrase,caption|4|6
社恐幽默|Introvert Humor|关机的对话气泡|空电量与沙发|STATUS,OFFLINE,BY CHOICE
像素游戏|Retro Gaming|原创八位像素手柄|像素心与存档旗帜|PLAYER 02,RESPAWN,LEVEL 18
读书俱乐部|Book Club|摊开的书里长出野花|阅读灯照亮一叠书脊|AFTER HOURS,ONE MORE PAGE,BOOK CLUB
健身铁馆|Gym Culture|杠铃片与粉笔手印|摇杯旁的小闪电|LEG DAY,HEAVY SETS,REPEAT
园艺植物|Plant People|盆栽蕨叶和园艺剪|种子袋与发芽土壤|GARDEN CLUB,PLANT PERSON,ZONE 7
手工编织|Craft & Stitch|毛线团连成心形|绣绷和剪刀|MADE BY HAND,STITCH CLUB,SUNDAYS
@宠物与动物|title,pet,breed|2|7
狗狗家长|Dog Parent|犬耳和一枚爪印|项圈名牌与小骨头|DOG MOM,SCOUT,GOLDEN RETRIEVER
猫咪家长|Cat Parent|打盹的猫趴在窗沿|月亮围住猫尾巴|CAT DAD,MISO,TABBY
宠物纪念|Pet Memorial|一对翅膀和小爪印|野花环绕项圈|ALWAYS WITH ME,LUCKY,2011–2025
马术生活|Equestrian|马头侧影与缰绳|马蹄铁中的草地|BARN CREW,MAPLE,QUARTER HORSE
农场动物|Farm Animals|毛茸茸的高地牛|咬着雏菊的小山羊|PASTURE CLUB,CLOVER,HIGHLAND
趣味野生动物|Silly Wildlife|戴墨镜的浣熊|抱咖啡的负鼠|LATE NIGHT,SNACK CREW,TRASH PANDA
@工作与身份|team,role,name|0|1
护理夜班|Nurse Shift|听诊器围住月亮|咖啡杯上的心电折线|NIGHT SHIFT,RN,CASEY
教师教室|Teacher Life|铅笔和粉笔小星星|苹果与摊开的讲义|THIRD GRADE,TEACHER,MS. PARK
消防救援|Fire Crew|两把斧头和水带|无编号头盔与梯子|STATION 08,RESCUE,JONES
木工匠人|Carpentry|角尺和羊角锤|树木年轮与木刨|WORKSHOP,BUILDER,SAM
卡车公路|Trucker Life|长头卡车穿过山口|后视镜内的公路日落|NIGHT ROUTE,LONG HAUL,UNIT 09
信仰社群|Faith Community|日出光芒与小十字架|橄榄枝与白鸽|SUNDAY,GRACE,TOGETHER
@美食与日常|label,main,tagline|4|3
庭院烧烤|Backyard BBQ|炭火烤架与交叉夹子|烟熏炉冒出的云团|BACKYARD,PIT CREW,LOW & SLOW
咖啡日常|Coffee Culture|搪瓷杯和太阳|滴滤壶与烘焙豆|BEFORE NOON,COFFEE,FIRST
美式餐馆|Roadside Diner|棋盘格上的奶昔|复古餐吧霓虹箭头|OPEN LATE,DINER,EXIT 22
披萨幽默|Pizza Club|拉丝披萨切片|披萨盒与滑板|EXTRA CHEESE,SLICE CLUB,AFTER DARK
精酿社交|Craft Brewery|啤酒花与麦穗|木桶旁的一对玻璃杯|LOCAL TAP,BREW CREW,SMALL BATCH
辣酱趣味|Hot Sauce|带火焰的小辣椒|复古调味瓶与辣度刻度|HEAT INDEX,SPICY,LEVEL 07
@节日与人生节点|occasion,name,detail|3|7
万圣节|Halloween|南瓜灯和黑猫|滑板上的小幽灵|OCTOBER,SPOOKY CREW,31
圣诞家庭装|Christmas Family|雪松与针织雪花|屋顶烟囱和驯鹿|HOLIDAY CREW,MILLER,FAMILY TRIP
情人节|Valentine Couple|心形邮票和信封|系结的双樱桃|BETTER TOGETHER,AVA + LEE,02.14
婚礼派对|Wedding Weekend|香槟杯和缎带|海边拱门与小花束|BRIDE CREW,AVERY,06.12
母亲节|Mother's Day|野花和一颗心|蜡笔手绘花瓶|MAMA,ROSE,SINCE 2019
父亲节|Father's Day|旧工具箱和晨光|湖畔小船与松树|DAD,ALEX,EST. 2018
`
const catalog=[]
let meta
for(const line of source.trim().split('\n')){
  const a=line.split('|')
  if(line.startsWith('@')){meta=a;continue}
  const [title,en,a1,a2,sample]=a
  const [group,fields,layout,ink]=meta
  catalog.push({id:en.toLowerCase().replace(/[^a-z0-9]+/g,'-'),group:group.slice(1),title,en,ideas:[a1,a2],fields:fields.split(','),layout:+layout,ink:+ink,sample})
}
if(typeof module!=='undefined')module.exports=catalog
else root.US_CATALOG=catalog
})(globalThis)

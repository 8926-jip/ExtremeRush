"""Build the offline heading subset. See docs/ASSET_LICENSES.md for fonts and OFL terms."""
from pathlib import Path
from shutil import copyfile
import sys

from fontTools.ttLib import TTFont
from fontTools import subset
from fontTools.varLib.instancer import instantiateVariableFont

src = Path(sys.argv[1])
out = Path(__file__).resolve().parents[3] / 'static' / 'er008' / 'type'
out.mkdir(parents=True,exist_ok=True)
cn = src / '@fontsource-variable' / 'noto-sans-sc'
en = src / '@fontsource' / 'barlow-condensed'
copyfile(en/'files/barlow-condensed-latin-800-italic.woff2',out/'barlow-condensed-800i.woff2')
for folder, name in [(en,'OFL-Barlow.txt'),(cn,'OFL-NotoSansSC.txt')]:
    lines=(folder/'LICENSE').read_text(encoding='utf-8').splitlines()
    (out/name).write_bytes(('\n'.join(line.rstrip() for line in lines)+'\n').encode('utf-8'))
glyphs = ('极速狂飙限赛道开始游戏进入车库改装设置音效画质选项返回主菜单我的驾驶出战当前'
          '疾风赤焰苍蓝性能引擎操控制动解锁未拥有已金币升级满购买不足装备为分享'
          '海景直云端回环钢构廊山公路峡谷飞跃挑战特技竞障碍平衡漂移驾驶'
          '计时纪录最佳成绩完成通过关卡暂停继续重新失败冲线奖励基础翻倍领取下一'
          '支援金币结算本次用分段速度倒油门刹视角置手动自动转向收集检查点'
          '资源署名授权音乐显示操作控制低中高开关退出确认取消总耗时突破目标准备'
          '海景直道云端回环钢构回廊山海长路峡谷试炼声与许可车库改装')
font=TTFont(cn/'files/noto-sans-sc-chinese-simplified-wght-normal.woff2')
font.recalcTimestamp=False
print('CJK fallback:', ''.join(sorted(set(glyphs)-set(map(chr,font.getBestCmap())))))
opt=subset.Options()
opt.name_IDs=['*']
opt.name_languages=['*']
opt.layout_features=[]
ss=subset.Subsetter(options=opt)
ss.populate(text=glyphs)
ss.subset(font)
font=instantiateVariableFont(font,{'wght':900},inplace=True)
for i in [1,3,4,6,16,17]:
    font['name'].removeNames(nameID=i)
for i,name in [(1,'ER Heading'),(3,'ER Heading 1'),(4,'ER Heading'),(6,'ERHeading')]:
    font['name'].setName(name,i,3,1,1033)
font.flavor='woff2'
font.save(out/'er-heading.woff2')
print('ER Heading', (out/'er-heading.woff2').stat().st_size)

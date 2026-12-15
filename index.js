/**
 * 酒馆角色卡画廊插件
 * ===================
 * 作用：不额外生成界面，直接改造 SillyTavern「角色管理」面板中的角色卡列表：
 *   1. 保留顶部“酒馆按钮”（当前角色名）+ 搜索框 + 导入角色卡 / 外链导入 两个按钮；
 *   2. 其余按钮（新建 / 群聊 / 收藏 / 标签 / 文件夹等）收进“更多”按钮，点按不跳页；
 *   3. 隐藏排序框、搜索图标、原生搜索栏、分页条；
 *   4. 把角色卡改成两列大图卡片：完整展示角色头像，底部依次为 标签 / 名字 / 备注，
 *      右上角有一个默认隐形、按下时才显示的编辑按钮，可编辑标签、备注；
 *   5. 颜色、字体、字号全部使用酒馆主题变量，跟随酒馆美化。
 *
 * v2.5.0 重构说明：
 *   此前多次尝试“给 ST 原生 .character_select 卡片加 CSS/!important/inline 样式”都失败，
 *   实测有另一张更高优先级的样式表（高度怀疑“安卓宿主/酒馆助手”）在覆盖卡片的
 *   margin/padding/height，导致卡片被压扁、头像互相重叠。
 *   本版彻底不再给原生卡“套样式”，而是把每张原生卡的内容重建成全新的
 *   ccg-* DOM 节点（ccg-card / ccg-media / ccg-img / ccg-overlay），用 inline + !important
 *   只布局这些自有节点。其它扩展只认识 ST 的类名，不会碰 ccg-*，从根源上消除冲突。
 *
 * v2.6.0：文字（标签 → 名字 → 备注）改为直接叠在图片底部（带渐变遮罩），
 *   标签参考小红书样式，每个标签前带一个圆点；图片仍完整展示、不裁切。
 *
 * v2.6.1：修复编辑弹窗在部分安卓 WebView 上跑到页面顶部、没有居中遮罩的问题；
 *   标签圆点颜色改为 CSS 变量 --ccg-tag-dot-color，方便随时换色。
 *
 * v2.6.2：编辑弹窗改成直接在“屏幕视口”居中（top/left 50% + translate），不再依赖
 *   flex 居中；并加了运行时检测，若 fixed 定位仍失效，自动回退为按当前滚动位置
 *   绝对定位到可视区中央，彻底避免弹窗卡在页面顶部。
 *
 * v2.7.0：标签编辑改为“已保存标签胶囊 + 输入框”的形式——标签区在上、输入框在下，
 *   每个标签胶囊后面带 X 可单独删除；去掉“用逗号分隔”的提示文字。
 *
 * v2.8.0：
 *   1. 随机颜色只加在「角色卡列表里标签前面的圆点」上（每个标签一个稳定颜色），
 *      编辑弹窗里的标签胶囊改回中性主题色；
 *   2. 弹窗不再 append 到 body，而是放进角色管理面板内部，并阻止 touchstart/mousedown
 *      冒泡——根因是 ST 的 $('html').on('touchstart mousedown') 会“点击抽屉外部就收起
 *      抽屉”，把角色面板关掉、跳回聊天界面；
 *   3. 卡片右上角小铅笔默认完全隐形（opacity:0），仅在按下（:active）或键盘聚焦
 *      （:focus-visible）时显示。
 *
 * v2.9.0：
 *   1. 顶部去掉“热切换区”（收藏头像/收藏提示文字）和固定按钮，把“角色列表”图标与
 *      “林复”当前角色名、导入/外链导入按钮放成同一行；
 *   2. 导入 / 外链导入只保留图标，去掉按钮底色、边框；
 *   3. 角色卡去掉最外圈边框与底色，只保留图片本体；
 *   4. 两列卡片间距收紧（列/行 8px），更接近小红书卡片密度。
 *
 * v2.9.1：
 *   修复 v2.9.0 把“三条横线”（角色列表图标）误移进“导入按钮栏”，导致在角色编辑器里
 *   这个返回按钮消失、回不到角色卡列表的问题。现改回放进全局顶部 #right-nav-panel-tabs，
 *   与“厉承修”同一行，角色列表 / 角色编辑器都能看到。
 *
 * v2.10.0：
 *   1. 编辑标签/备注保存后，列表重新渲染并自动滚回刚才那张角色卡，不再跳到最上面；
 *   2. 每张卡片左上角增加“收藏”按钮（默认隐形，按下/聚焦时显示）；
 *   3. 排序规则：收藏的角色优先排前面，收藏组与非收藏组内部都按“最近聊天时间，否则
 *      导入时间”从新到旧排列；
 *   4. 导入角色卡、外链导入、收纳（···）三个按钮与“厉承修”放在同一行，搜索框移到下面。
 *
 * v2.11.0：
 *   1. 收藏按钮图标换成「猫猫的猫」里的小猫图标（内联 SVG）；
 *   2. 已收藏的角色卡左上角持续显示小猫图标，再次点击即可取消收藏；未收藏仍默认隐形、
 *      按下/聚焦时显示；
 *   3. 移除「扩展程序」面板里的“角色卡画廊”项与诊断功能，整个插件不再出现在扩展面板。
 *
 * v2.12.0：
 *   1. 收藏小猫图标放大到约 2 倍，颜色改为银白色；
 *   2. 角色卡详情（编辑器）顶部不再显示角色名，改为显示「角色备注」（没有备注则不显示）；
 *      角色卡列表顶部仍显示 角色名 + 图标。
 *
 * v2.13.0：
 *   1. 收藏小猫按钮去掉圆底/底色，只保留小猫图标本身；
 *   2. 角色卡详情（编辑器）顶部：备注与“三条横线”保持同一行（单行省略），
 *      并隐藏 导入角色卡 / 外链导入 / 收纳（···）按钮；列表页仍显示这些按钮。
 *
 * v2.13.1：
 *   1. 角色详情（编辑器）顶部的“三条横线”图标与列表页图标顶部对齐，位置一致；
 *   2. 详情页备注改为完整展示、可换行、不显示省略号。
 *
 * v2.13.2：
 *   1. 角色列表页顶部的“三条横线”图标也改为顶部对齐（与角色详情页一致），
 *      无论列表页还是详情页，三条横线按钮都固定在同一视觉位置。
 *
 * v2.13.3：
 *   1. 三条横线按钮改为与“当前角色名”文字垂直居中对齐，按钮随文字下移到同一行；
 *   2. 角色详情页沿用相同的垂直居中规则，与角色列表页按钮位置保持一致。
 *
 * v2.13.4：
 *   1. 回退为顶部对齐：先把两个面板的三条横线按钮固定在顶部，保证两边位置一致；
 *   2. 角色列表页的“当前角色名”行往上提，与三条横线顶部对齐；
 *   3. 角色详情页的角色备注行同样往上提，与三条横线顶部对齐。
 *
 * v2.13.5：
 *   1. 三条横线按钮保持顶部对齐基准，再下移 0.6em，使其视觉中心与角色名/备注第一行对齐；
 *   2. 角色详情页与角色列表页使用相同偏移，两个面板的三条横线按钮位置一致。
 *
 * v2.13.6：
 *   1. 继续下移三条横线按钮到 0.68em，使按钮最下面一条线尽量接近“楚”字最下面；
 *   2. 角色详情页按钮沿用相同偏移。
 *
 * v2.13.7：
 *   1. 再加大下移到 0.82em，使三条横线按钮最下面一条线与“楚”字最下面平齐；
 *   2. 角色详情页按钮沿用相同偏移。
 *
 * v2.13.8：
 *   1. 角色卡网格间距收紧：列/行间距和外围留白从 8px 调整为 4px；
 *   2. 卡片圆角从 14px 调整为 8px，更接近小红书卡片观感。
 *
 * v2.13.9：
 *   1. 修复 forceInline 用 camelCase 调用 style.setProperty 导致部分样式被忽略的问题，
 *      统一转成 kebab-case 后再写入；
 *   2. 角色详情页备注现在能正确换行并完整显示，不再只显示一半。
 *
 * v2.13.10：
 *   1. 代码重构：移除与 style.css 完全重复的内联样式、未使用的常量与死代码，
 *      保持所有功能与视觉效果不变。
 *
 * v2.13.11：
 *   1. 修复角色详情页顶部备注闪烁：编辑器打开后，ST 仍会周期性触发
 *      CHARACTER_PAGE_LOADED，之前的逻辑会把“角色名 + 导入按钮”重新刷回顶部，
 *      与备注互相覆盖。现在列表页头部逻辑在编辑器打开时直接跳过，不再互相打架。
 *
 * v2.13.12：
 *   1. 详情页备注改为纯展示、不响应点击，避免点备注时触发酒馆原生“当前角色名”
 *      按钮的跳转，和列表页头部来回切换造成闪烁；返回列表仍用左侧三条横线按钮。
 *
 * v2.14.0：
 *   1. 排序规则改为：收藏在最前面 → 其次“新导入”（还没打开聊过天的卡，按导入时间
 *      从新到旧）→ 最后按“最近打开”时间从新到旧；
 *   2. 三条横线、导入角色卡、外链导入、收纳（···）按钮改为与当前角色名垂直居中对齐
 *      （角色列表页与角色详情页同步生效，详情页以备注文字为基准）。
 *
 * v2.14.1：
 *   1. 修复切到角色详情页时三条横线按钮上移：三条横线改为“顶锚定”（与角色名第一行
 *      同一几何位置，不再随行高居中），详情页行顶补上与列表页相同的偏移，两页位置
 *      完全一致、切换时零位移；
 *   2. 导入角色卡 / 外链导入按钮图标底部与角色名文字底部对齐；
 *   3. 收纳（···）按钮保持与角色名垂直居中。
 *
 * v2.14.2：
 *   1. 修复 v2.14.1 的错位：角色名/备注按钮实际会被酒馆 fork 移到它自己的包装容器里，
 *      align-self 对它不再生效，导致三条横线跑到名字上方、详情页备注偏低；
 *   2. 改用 transform 逐像素校正（不受父级布局影响）：
 *      - 三条横线按钮与角色名文字垂直居中（中心重合）；
 *      - 三条横线按钮在列表页与详情页落在完全相同的像素位置（切换零位移）；
 *      - 详情页备注第一行与列表页角色名同一位置；
 *      - 导入/外链图标最下方与角色名文字最下方对齐，收纳（···）上下居中。
 *
 * v2.14.3：
 *   1. 三条横线按钮的图标换成「猫猫的猫」小猫图标（与卡片收藏按钮同款内联 SVG）；
 *   2. 对齐不再用写死的像素偏移，改为运行时量测真实位置自校准：
 *      - 列表页：小猫图标中心与角色名文字中心完全重合（垂直居中）；
 *      - 详情页：小猫图标保持列表页同一位置（切换零位移），备注第一行与角色名同位置。
 *
 * v2.14.4：
 *   1. 修复 fork 把旧“圆点+三条横线”图标重绘回按钮、与小猫并排显示的问题：
 *      小猫只追加不清空按钮，旧图标由 style.css 永久隐藏，不与 fork 抢内容；
 *   2. 小猫大小改为跟随角色名字号（≈0.78×名字字号），不再跟随 --mainFontSize 变大；
 *   3. 对齐不再依赖 h2 节点存在；新增每 1.5 秒定时自校准，fork 覆盖样式后自动修正。
 *
 * v2.14.5：
 *   1. 修复定时自校准导致小猫图标每 1.5 秒上下跳动：量位置前先排除已加的 transform，
 *      偏移与上次一致（≤0.25px）就不重写样式，自校准变成幂等操作；
 *   2. 小猫放大：≈1.0 × 角色名字号（比角色名文字略大、更醒目）。
 *
 * v2.14.6：
 *   1. 小猫再放大：≈1.25 × 角色名字号；
 *   2. 外链导入并入“收纳（···）”菜单：顶行不再显示外链导入按钮，
 *      菜单第一项即“外链导入”（按钮本体隐藏、功能保留，点菜单代触发）。
 *
 * v2.14.7：
 *   1. 小猫改为与角色名文字上下对齐：猫盒顶边 = 名字文字顶边、底边 = 名字文字底边
 *      （用 Range.getClientRects() 量取名字的真实字形框，猫盒为正方形、高度 = 名字高度）；
 *      详情页仍复用列表页基准，两页零位移。
 *
 * v2.14.8：
 *   1. 修正猫的“可见尺寸”：猫图案在 viewBox 里只占上端 58%，导致 v2.14.7 的猫偏小。
 *      现把 viewBox 收紧到图案本身，并按角色名真实字形框等比放大（宽 = 高 × 24/13.9），
 *      图案顶边 = 名字顶边、底边 = 名字底边；
 *   2. 名字字形框改用 canvas 实际字形度量（actualBoundingBox），不再用行盒；
 *   3. 导入按钮图标换成纸飞机（底边对齐名字底边）；
 *   4. 收纳按钮图标换成小鱼（中心对齐名字中心）；
 *   5. 外链导入保持不变（仍在收纳菜单第一项，图标不变）。
 */

import {
    eventSource,
    event_types,
    characters,
    saveSettingsDebounced,
    printCharacters,
    select_selected_character,
    setCharacterId,
    selectCharacterById,
    setActiveCharacter,
    setActiveGroup,
} from '../../../../script.js';
import { extension_settings } from '../../../../scripts/extensions.js';
import { tags, tag_map } from '../../../../scripts/tags.js';
import { accountStorage } from '../../../../scripts/util/AccountStorage.js';

console.log('[character-card-gallery] 模块已开始加载');

const extensionName = 'character-card-gallery';
const PER_PAGE_KEY = 'Characters_PerPage';
const LARGE_PAGE_SIZE = '1000';

const defaultSettings = {
    /** 用户自定义的角色备注，key 为角色头像文件名 */
    notes: {},
    /** 本插件的收藏集合，key 为角色头像文件名，value 为 true */
    favorites: {},
};

let currentQuery = '';

/* ------------------------------------------------------------------ *
 * 设置
 * ------------------------------------------------------------------ */
function loadSettings() {
    extension_settings[extensionName] = extension_settings[extensionName] || {};
    const s = extension_settings[extensionName];
    for (const [k, v] of Object.entries(defaultSettings)) {
        if (!(k in s)) s[k] = v;
    }
}

function getNotesStore() {
    if (!extension_settings[extensionName].notes) {
        extension_settings[extensionName].notes = {};
    }
    return extension_settings[extensionName].notes;
}

function getFavoritesStore() {
    if (!extension_settings[extensionName].favorites) {
        extension_settings[extensionName].favorites = {};
    }
    return extension_settings[extensionName].favorites;
}

/* 是否收藏：
   优先用本插件自己的收藏集合（按头像文件名记）；如果从未在本插件里点过收藏按钮，
   则回退到酒馆原生的 fav 状态，让用户之前用酒馆收藏过的角色也能直接生效。 */
function isFav(chid) {
    const character = characters[chid];
    if (!character || !character.avatar) return false;
    const store = getFavoritesStore();
    if (store[character.avatar] !== undefined) return store[character.avatar] === true;
    return character.fav === true || character.fav === 'true';
}

function toggleFav(chid) {
    const character = characters[chid];
    if (!character || !character.avatar) return;
    const store = getFavoritesStore();
    store[character.avatar] = !isFav(chid);
    saveSettingsDebounced();
    renderCards(true);
    scrollToCard(chid);
}

/**
 * 取角色的备注：
 * 优先显示用户在本插件里自定义的备注；如果用户从未写过，则回退到角色卡自带的“作者备注”。
 */
function getNote(character) {
    if (!character) return '';
    const custom = getNotesStore()[character.avatar];
    if (typeof custom === 'string') return custom;
    return (character.data && typeof character.data.creator_notes === 'string')
        ? character.data.creator_notes
        : '';
}

/* ------------------------------------------------------------------ *
 * 工具函数
 * ------------------------------------------------------------------ */
function escapeHtml(str) {
    return String(str ?? '')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');
}

function uuid() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }
    return 'tag-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
}

function eqCI(a, b) {
    return String(a ?? '').toLowerCase() === String(b ?? '').toLowerCase();
}

/* 角色卡列表里“标签前面的圆点”用色板：不同标签不同颜色、同一标签颜色稳定，
   避免每次重绘都重新随机导致颜色闪跳。 */
const TAG_COLORS = [
    '#e05d5d', '#e8843c', '#c9a227', '#4e9f5a', '#2f9e8f',
    '#3a86c8', '#6c5ce7', '#a05eb5', '#d64f9f', '#e0679c',
];
function tagDotColor(name) {
    let h = 0;
    const s = String(name ?? '');
    for (let i = 0; i < s.length; i++) {
        h = ((h << 5) - h + s.charCodeAt(i)) | 0;
    }
    return TAG_COLORS[Math.abs(h) % TAG_COLORS.length];
}

function getTagsForCharacter(chid) {
    const character = characters[chid];
    if (!character) return [];
    const ids = tag_map[character.avatar] || [];
    const list = [];
    for (const id of ids) {
        const tag = tags.find(x => x.id === id);
        if (tag) list.push(tag);
    }
    return list;
}

/* 酒馆的角色卡头像缩略图是“方形裁切”，所以列表里永远看不到完整图。
   这里改用 /characters/<文件名> 直接取原始大图，完整展示、不裁切。 */
function getFullAvatarUrl(character) {
    if (!character || !character.avatar || character.avatar === 'none') return '';
    return '/characters/' + encodeURIComponent(character.avatar);
}

/* 收藏按钮用的小猫图标（取自「猫猫的猫」底部触发器“默认小猫”，内联 SVG） */
const CCG_FAV_CAT_SVG = '<svg viewBox="0 1.6 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" stroke="none" d="M3.309 5.116a.87.87 0 0 1 .958.24L7.369 8.89h9.262l3.102-3.536a.867.867 0 0 1 1.52.573v7.807H24v1.735h-4.482V8.232l-1.842 2.099a.87.87 0 0 1-.652.295H6.976a.87.87 0 0 1-.652-.295l-1.842-2.1v7.239H0v-1.735h2.747V5.928c0-.362.224-.685.562-.812m16.209 12.089H24v1.735h-4.482zM0 17.205h4.482v1.735H0zm9.253-2.892a1.157 1.157 0 1 1-2.314 0a1.157 1.157 0 0 1 2.314 0m7.807 0a1.157 1.157 0 1 1-2.313 0a1.157 1.157 0 0 1 2.313 0"/></svg>';

/* 小猫图案在 viewBox 里的真实范围（栅格化实测）：x 0~24、y 5.05~18.95。
   原 viewBox“0 1.6 24 24”下半截是空的，直接等比放大会让可见的猫偏小。
   注入时把 viewBox 收紧到图案本身，猫盒的“顶边/底边”才等于图案的顶边/底边。 */
const CCG_CAT_VIEWBOX = '0 5.05 24 13.9';

/* 导入按钮图标：纸飞机（可爱描边风，与小猫同系列），viewBox 已收紧到图案 */
const CCG_PLANE_SVG = '<svg viewBox="2.4 3.2 19.1 18.2" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.5 3.4 L2.6 10.4 L11 13.6 L14.1 21.4 L21.5 3.4 Z"/><path d="M11 13.6 L21.5 3.4"/></svg>';

/* 收纳按钮图标：小鱼（可爱描边风，与小猫同系列），viewBox 已收紧到图案 */
const CCG_FISH_SVG = '<svg viewBox="1.7 2.9 21.5 14.6" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.1 8.7 L6 10.8 L6 13.5 L2.1 15.6"/><ellipse cx="13" cy="12.1" rx="6.9" ry="5.1"/><circle cx="15.6" cy="10.4" r="0.95" fill="currentColor" stroke="none"/><path d="M15.1 14.3 q1.6 1.1 3.5 0.4"/><circle cx="21" cy="6.3" r="1.05"/><circle cx="22.4" cy="3.8" r="0.72"/></svg>';


/* ------------------------------------------------------------------ *
 * 顶部工具栏改造
 * ------------------------------------------------------------------ */
/* 关闭酒馆原生的“网格视图”（charListGrid），避免它把卡片压成小图、
   限制卡片/文字宽度为 100px，并隐藏标签和备注。 */
function disableNativeGrid() {
    try {
        document.body.classList.remove('charListGrid');
    } catch (e) {
        console.warn('[character-card-gallery] 移除 charListGrid 失败', e);
    }
    try {
        if (typeof power_user !== 'undefined' && power_user) {
            power_user.charListGrid = false;
        }
    } catch (e) {
        /* power_user 未引入时忽略 */
    }
}

/* 顶部：新增搜索框；只保留 导入角色卡 + 外链导入，其余按钮收进“更多”。
   布局：林复（当前角色名）和 导入/外链 放在同一排，搜索框移到这排下面。 */
function buildHeader() {
    // 1) 让“三条横线”（角色列表图标）和“厉承修”（当前角色名）放在同一行：
    //    都放进全局顶部 #right-nav-panel-tabs，这样无论角色列表还是角色编辑器都能看到、
    //    都能点三条横线返回角色卡列表。
    const tabs = document.getElementById('right-nav-panel-tabs');
    const selectedCh = document.getElementById('rm_button_selected_ch');
    const listBtn = document.getElementById('rm_button_characters');
    if (tabs) {
        if (listBtn && listBtn.parentElement !== tabs) {
            tabs.prepend(listBtn);
        }
        if (selectedCh && selectedCh.parentElement !== tabs) {
            // “厉承修”本来就在这个全局顶部；若被挪走过，放回三条横线后面
            if (listBtn && listBtn.parentElement === tabs) {
                listBtn.after(selectedCh);
            } else {
                tabs.prepend(selectedCh);
            }
        }
    }
    // 隐藏热切换区的收藏头像和“固定”按钮，但保留三条横线按钮本身
    const pinDiv = document.getElementById('rm_button_panel_pin_div');
    if (pinDiv) {
        forceInline(pinDiv, { display: 'none' });
    }
    const hotSwap = document.getElementById('HotSwapWrapper');
    if (hotSwap) {
        forceInline(hotSwap, { display: 'none' });
    }
    // 这一整行现在只剩已移走的三条横线，没有可见内容了 → 隐藏整行，让“厉承修”升到最顶部
    const topSwap = document.getElementById('CharListButtonAndHotSwaps');
    if (topSwap) {
        forceInline(topSwap, { display: 'none' });
    }

    // 1.5) 把 导入角色卡 移到顶部那一行，紧跟在“厉承修”后面（搜索框上面）；
    //      外链导入（v2.14.6）不再放顶行，收进“收纳（···）”菜单，按钮本体隐藏但功能保留，
    //      在“行内垂直居中”的基准上再按实测下移：图标最下方与角色名文字最下方对齐
    const importBtn = document.getElementById('character_import_button');
    const externalBtn = document.getElementById('external_import_button');
    if (tabs && selectedCh) {
        let anchor = selectedCh;
        for (const el of [importBtn, externalBtn]) {
            if (el && el.parentElement !== tabs) {
                anchor.after(el);
            }
            if (el) anchor = el;
        }
        if (importBtn) {
            ensureImportIcon(importBtn);
            forceInline(importBtn, { alignSelf: 'center', marginTop: '0', position: 'relative', top: '-0.25px' });
        }
        if (externalBtn) {
            // 并入收纳菜单：按钮隐藏（点击由菜单里的“外链导入”代触发），不再占顶行
            forceInline(externalBtn, { display: 'none' });
        }
    }

    // 2) 搜索框：放在按钮栏下方，按角色名 / 标签搜索
    if (!$('#card-feed-search').length) {
        const wrap = $('<div>', { id: 'card-feed-search', class: 'card-feed-search' });
        const input = $('<input>', {
            type: 'search',
            placeholder: '搜索角色名或标签…',
        });
        input.attr('autocomplete', 'off');
        const clear = $('<i>', {
            class: 'fa-solid fa-xmark card-feed-search-clear',
            title: '清空搜索',
        });
        wrap.append(input, clear);
        wrap.insertAfter('#rm_button_bar');

        input.on('input', function () {
            const value = String(this.value);
            wrap.toggleClass('has-value', Boolean(value));
            applySearch(value);
        });

        clear.on('click', function () {
            input.val('');
            wrap.removeClass('has-value');
            applySearch('');
            input.trigger('focus');
        });

        // 点“酒馆按钮”进入原生编辑器/切换时，同步清空搜索
        $('#rm_button_selected_ch').on('click', function () {
            input.val('');
            wrap.removeClass('has-value');
            applySearch('');
        });
    }

    // 3) “更多”按钮：只保留 导入角色卡，其余按钮收进菜单；按钮图标为小鱼（v2.14.8）
    if (!$('#card-feed-menu-btn').length) {
        const btn = $('<button>', {
            id: 'card-feed-menu-btn',
            type: 'button',
            class: 'card-feed-menu-btn',
            title: '更多',
        });
        const fishSpan = $('<span>', { class: 'ccg-menu-icon' }).html(CCG_FISH_SVG);
        btn.append(fishSpan);
        const menu = $('<div>', { id: 'card-feed-menu', class: 'card-feed-menu' });

        // 菜单稍后插到“···”按钮后面（见下方），这样展开时正好紧贴在顶部按钮行之下

        // 收纳项：点按直接触发对应原生按钮（按钮保持原位，只隐藏，不移动 → 不跳页）
        const menuItems = [
            { icon: 'fa-solid fa-link', label: '外链导入', run: () => $('#external_import_button').trigger('click') },
            { icon: 'fa-solid fa-user-plus', label: '新建角色', run: () => $('#rm_button_create').trigger('click') },
            { icon: 'fa-solid fa-users-gear', label: '新建群聊', run: () => $('#rm_button_group_chats').trigger('click') },
            { icon: 'fa-solid fa-star', label: '收藏', run: () => $('#rm_characters_block .rm_tag_filter .filterByFavorites').trigger('click') },
            { icon: 'fa-solid fa-users', label: '群聊筛选', run: () => $('#rm_characters_block .rm_tag_filter .filterByGroups').trigger('click') },
            { icon: 'fa-solid fa-folder-plus', label: '文件夹', run: () => $('#rm_characters_block .rm_tag_filter .filterByFolder').trigger('click') },
            { icon: 'fa-solid fa-gear', label: '管理标签', run: () => $('#rm_characters_block .rm_tag_filter .manageTags').trigger('click') },
            { icon: 'fa-solid fa-tags', label: '显示标签', run: () => $('#rm_characters_block .rm_tag_filter .showTagList').trigger('click') },
            { icon: 'fa-solid fa-filter-circle-xmark', label: '清除筛选', run: () => $('#rm_characters_block .rm_tag_filter .clearAllFilters').trigger('click') },
        ];

        for (const item of menuItems) {
            const row = $('<div>', { class: 'card-feed-menu-row', role: 'button' });
            row.append(
                $('<i>', { class: item.icon + ' card-feed-menu-icon' }),
                $('<span>', { class: 'card-feed-menu-label', text: item.label }),
            );
            row.on('click', function (e) {
                e.preventDefault();
                e.stopPropagation();
                menu.removeClass('open');
                try {
                    item.run();
                } catch (err) {
                    console.error('[character-card-gallery] 菜单操作失败', err);
                }
            });
            menu.append(row);
        }

        // “更多”放在“外链导入”旁边，菜单紧跟其后（展开时紧贴顶部按钮行下方）；
        // 按钮本身与角色名垂直居中对齐
        $('#external_import_button').after(btn, menu);
        forceInline(btn.get(0), { alignSelf: 'center', marginTop: '0', position: 'relative', top: '0.5px' });

        // 只隐藏要收纳的原生按钮（保持原位，功能仍可用）；导入/外链/···已移到顶部行，
        // 按钮栏里没剩可见内容，整栏隐藏，搜索框接管其位置
        $('#rm_button_create, #rm_button_group_chats').hide();
        $('#character_sort_order, #rm_button_search, #form_character_search_form').hide();
        const buttonBarEl = document.getElementById('rm_button_bar');
        if (buttonBarEl) {
            forceInline(buttonBarEl, { display: 'none' });
        }
        $('#charListFixedTop .rm_tag_controls').addClass('card-feed-filters-hidden');

        // 打开/收起菜单
        btn.on('click', function (e) {
            e.stopPropagation();
            menu.toggleClass('open');
        });
        $(document).on('click', function (e) {
            if (!$(e.target).closest('#card-feed-menu-btn, #card-feed-menu').length) {
                menu.removeClass('open');
            }
        });
    }
}

/* ------------------------------------------------------------------ *
 * 搜索（按名字或标签）
 * ------------------------------------------------------------------ */
function applySearch(query) {
    currentQuery = query || '';
    const q = currentQuery.trim().toLowerCase();

    document.querySelectorAll('#rm_print_characters_block .ccg-card').forEach((card) => {
        const chid = Number(card.getAttribute('data-chid'));
        const character = characters[chid];
        if (!character) return;

        let show = true;
        if (q) {
            const name = String(character.name || '').toLowerCase();
            const tagNames = getTagsForCharacter(chid).map(t => String(t.name || '').toLowerCase());
            show = name.includes(q) || tagNames.some(n => n.includes(q));
        }

        card.style.setProperty('display', show ? 'block' : 'none', 'important');
    });
}

/* ------------------------------------------------------------------ *
 * 卡片重构渲染（v2.5.0 核心）
 * ------------------------------------------------------------------ */
/* 把 JS 风格的 camelCase 属性名转成 CSS 的 kebab-case，
   否则 style.setProperty 会静默忽略 camelCase 属性，导致部分样式不生效。 */
function toKebabCase(name) {
    return String(name).replace(/[A-Z]/g, m => '-' + m.toLowerCase());
}

/* 用 inline + !important 强写样式：优先级最高，任何主题 / 其它扩展都盖不过 */
function forceInline(el, styles) {
    if (!el) return;
    for (const [k, v] of Object.entries(styles)) {
        el.style.setProperty(toKebabCase(k), v, 'important');
    }
}

/* 标签行：参考图 2 的美化，每个标签前带一个“随机颜色”圆点（颜色加在这里，不在编辑弹窗） */
function buildTagsEl(tagList) {
    const wrap = document.createElement('div');
    wrap.className = 'ccg-tags';
    for (const t of tagList) {
        const tag = document.createElement('span');
        tag.className = 'ccg-tag';
        const dot = document.createElement('span');
        dot.className = 'ccg-tag-dot';
        dot.style.setProperty('background', tagDotColor(t.name), 'important');
        const label = document.createElement('span');
        label.className = 'ccg-tag-label';
        label.textContent = t.name;
        tag.append(dot, label);
        wrap.appendChild(tag);
    }
    return wrap;
}

/* 构建一张全新的角色卡（只用 ccg-* 自有类，其它扩展不认识、不会覆盖）。
   名字 / 备注 / 标签直接叠在图片底部（带渐变遮罩），图片本身完整展示、不裁切。 */
function buildCcgCard(chid) {
    const character = characters[chid];
    if (!character) return null;

    const card = document.createElement('div');
    card.className = 'ccg-card';
    card.setAttribute('data-chid', String(chid));
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');

    const media = document.createElement('div');
    media.className = 'ccg-media';

    const img = document.createElement('img');
    img.className = 'ccg-img';
    img.src = getFullAvatarUrl(character) || '';
    img.alt = String(character.name || '');
    img.decoding = 'async';
    media.appendChild(img);

    const overlay = document.createElement('div');
    overlay.className = 'ccg-overlay';

    const tagList = getTagsForCharacter(chid);
    if (tagList.length) {
        overlay.appendChild(buildTagsEl(tagList));
    }

    const nameEl = document.createElement('div');
    nameEl.className = 'ccg-name';
    nameEl.textContent = String(character.name || '');
    overlay.appendChild(nameEl);

    const note = getNote(character).trim();
    if (note) {
        const noteEl = document.createElement('div');
        noteEl.className = 'ccg-note';
        noteEl.textContent = note;
        overlay.appendChild(noteEl);
    }

    media.appendChild(overlay);

    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'ccg-edit fa-solid fa-pen';
    edit.title = '编辑标签 / 备注';
    edit.setAttribute('aria-label', '编辑标签 / 备注');

    // 收藏按钮：左上角；已收藏持续显示小猫图标，未收藏默认隐形、按下/聚焦时显示
    const fav = isFav(chid);
    const favBtn = document.createElement('button');
    favBtn.type = 'button';
    favBtn.className = fav ? 'ccg-fav ccg-fav-on' : 'ccg-fav';
    favBtn.title = fav ? '取消收藏' : '收藏';
    favBtn.setAttribute('aria-label', fav ? '取消收藏' : '收藏');
    favBtn.innerHTML = CCG_FAV_CAT_SVG;

    card.append(media, edit, favBtn);
    return card;
}

/* 排序键：收藏最前 → 其次“新导入”（还没打开聊过天的卡）→ 最后“最近打开”。
   新导入的按导入时间（create_date）从新到旧；打开过的按最近打开/聊天时间
   （date_last_chat）从新到旧。 */
function cardSortKey(chid) {
    const c = characters[chid];
    if (!c) return { fav: false, isNew: false, time: 0 };
    const lastChat = Number(c.date_last_chat) || 0;
    const created = Number(c.create_date) || 0;
    // 没有聊天记录 = 导入后还没打开过，视为“新导入的卡”
    const isNew = lastChat <= 0;
    const time = isNew ? created : lastChat;
    return { fav: isFav(chid), isNew, time };
}

/* 把当前角色卡滚动到可视区中央（保存/收藏后保持“还在这张卡这里”） */
function scrollToCard(chid) {
    if (chid === undefined || chid === null) return;
    const el = document.querySelector('#rm_print_characters_block .ccg-card[data-chid="' + chid + '"]');
    if (!el) return;
    try {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (e) {
        el.scrollIntoView();
    }
}

/* 顶部“当前角色名”按钮（#rm_button_selected_ch 里的 h2）：
   列表页显示角色名（单行省略），角色详情（编辑器）显示角色备注（完整展示、可换行）；
   没有备注时整个按钮隐藏。
   v2.14.4 说明：酒馆 fork 会异步重绘头部——把“圆点+三条横线”旧图标画回按钮里、
   覆盖我们的 inline 样式。因此：
   - 小猫图标改为“只追加、不清空”，fork 重绘出来的旧图标由 style.css 永久隐藏，
     不再与 fork 抢按钮内容；
   - 对齐不再依赖 h2 存在（fork 可能包装过按钮），改为对按钮整体量测；
   - 加一个定时自校准兜底，fork 每次覆盖后 1.5 秒内自动重新对齐。 */
function setSelectedChLabel(text, wrap) {
    const btn = document.getElementById('rm_button_selected_ch');
    const h2 = btn && btn.querySelector('h2');
    if (btn && h2) {
        h2.textContent = text || '';
        forceInline(btn, { display: text ? 'inline-flex' : 'none' });
        if (wrap) {
            // 详情页备注：只作为信息展示，不接受点击，避免点到备注时触发酒馆原生
            // “当前角色名按钮”的跳转逻辑，与列表页头部互相覆盖导致闪烁。
            forceInline(btn, {
                maxWidth: '100%',
                alignSelf: 'flex-start',
                pointerEvents: 'none',
            });
            forceInline(h2, {
                whiteSpace: 'normal',
                wordBreak: 'break-word',
                overflow: 'visible',
                textOverflow: 'clip',
                minWidth: '0',
                maxWidth: '100%',
            });
        } else {
            // 列表页角色名：保持可点击（进入编辑器），单行省略，给右侧按钮留出空间
            forceInline(btn, {
                maxWidth: '50%',
                alignSelf: 'flex-start',
                pointerEvents: 'auto',
            });
            forceInline(h2, {
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                minWidth: '0',
                maxWidth: '100%',
            });
        }
    } else if (btn) {
        // fork 包装过、找不到 h2：不动文字（fork 自己渲染），只确保可见并继续对齐
        forceInline(btn, { display: text ? 'inline-flex' : 'none' });
    }
    currentHeaderMode = wrap ? 'detail' : 'list';
    // 小猫图标顶锚定（两页基础位置一致），再用运行时量测做垂直居中/同位置校正
    const listBtn = document.getElementById('rm_button_characters');
    if (listBtn) forceInline(listBtn, {
        alignSelf: 'flex-start',
        marginTop: '0',
    });
    alignHeaderControls(wrap);
    // 酒馆 fork 可能在随后异步重绘头部，补一次自校准，保证最终对齐
    if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => alignHeaderControls(wrap));
    }
}

/* 把三条横线按钮的图标换成「猫猫的猫」小猫图标（与卡片收藏按钮同款，内联 SVG）。
   只追加、不清空按钮：fork 重绘出来的旧图标交给 style.css 隐藏，互不打架。
   幂等：已注入过就跳过。 */
function ensureCatIcon(listBtn) {
    if (!listBtn || listBtn.querySelector('.ccg-cat-icon')) return;
    const cat = document.createElement('span');
    cat.className = 'ccg-cat-icon';
    cat.innerHTML = CCG_FAV_CAT_SVG;
    listBtn.appendChild(cat);
    const svg = cat.querySelector('svg');
    if (svg) {
        svg.setAttribute('stroke-width', '2.2');
        // 收紧 viewBox：让可见的猫图案充满猫盒（否则下半截空画布让猫显得小）
        svg.setAttribute('viewBox', CCG_CAT_VIEWBOX);
    }
}

/* 导入按钮的图标换成纸飞机（v2.14.8）。
   只追加、不清空：fork 重绘出来的旧图标交给 style.css 隐藏，互不打架；幂等。 */
function ensureImportIcon(importBtn) {
    if (!importBtn || importBtn.querySelector('.ccg-import-icon')) return;
    const sp = document.createElement('span');
    sp.className = 'ccg-import-icon';
    sp.innerHTML = CCG_PLANE_SVG;
    importBtn.appendChild(sp);
}

/* 小猫初始兜底大小：跟随角色名字号（≈1.25 × 字号）；
   实际大小与位置随后由 alignHeaderControls 按角色名文字框精确设定
   （顶边=名字顶边、底边=名字底边）。 */
function sizeCatIcon(listBtn) {
    ensureCatIcon(listBtn);
    const cat = listBtn.querySelector('.ccg-cat-icon');
    if (!cat) return;
    let sz = 14;
    const nameBtn = document.getElementById('rm_button_selected_ch');
    if (nameBtn) {
        try {
            const fs = parseFloat(getComputedStyle(nameBtn).fontSize);
            if (Number.isFinite(fs) && fs > 0) sz = fs;
        } catch (e) {
            /* 忽略，退回默认 14px */
        }
    }
    const px = Math.max(14, Math.round(sz * 1.25 * 10) / 10).toFixed(1);
    forceInline(cat, { width: px + 'px', height: px + 'px' });
}

/* 运行时自校准对齐（替代写死偏移）：
   - 列表页：小猫/纸飞机按“角色名真实字形框”对齐——猫图案顶边 = 名字顶边、底边 = 名字底边
     （等比放大，宽高比 24:13.9）；纸飞机底边 = 名字底边；小鱼（收纳）中心 = 名字中心。记录基准；
   - 详情页：三个图标保持列表页基准的位置与大小（两页零位移），备注第一行与角色名同位置。
   幂等设计：量位置时先排除已加的 transform（量完立刻还原，不产生闪烁），
   算出偏移与上一次一致（≤0.25px）就不重复写样式——定时自校准不会引起跳动。 */
let headerAlignRef = null; // { nameTopY, nameBottomY, nameCenterY, nameH } 相对视口，px
let currentHeaderMode = 'list';
let lastCatDy = null;
let lastCatW = null;
let lastCatH = null;
let lastImportDy = null;
let lastImportH = null;
let lastMenuDy = null;
let lastMenuW = null;
let lastMenuH = null;
let lastNoteDy = null;

/* 量取元素不含 transform 的基础位置（暂存并清掉 transform，量完立即还原，
   同一 JS 任务内不会触发重绘，用户看不到闪烁） */
function baseRect(el) {
    const prev = el.style.getPropertyValue('transform');
    const prevPrio = el.style.getPropertyPriority('transform');
    el.style.setProperty('transform', 'none');
    const r = el.getBoundingClientRect();
    if (prev) {
        el.style.setProperty('transform', prev, prevPrio);
    } else {
        el.style.removeProperty('transform');
    }
    return r;
}

/* 角色名文字的真实字形框（不是行盒！）：
   用 canvas 量出文字的实际字形高度（actualBoundingBox），
   再把它在 h2 行盒里上下居中，得到“冼兆庭”三个字本身的顶边/底边。
   失败时退回 Range.getClientRects()，再退回 h2 行盒。 */
function nameBoxRect(btn) {
    const h2 = btn && btn.querySelector('h2');
    const el = h2 || btn;
    if (!el) return null;
    let r = null;
    const text = (h2 && h2.textContent) || '';
    if (h2 && text && typeof document !== 'undefined') {
        try {
            const cs = getComputedStyle(h2);
            // 计算后的 font 简写里可能带 “/行高”，去掉它才合法
            const font = cs.font.replace(/\/\s*[^ ]+/, '');
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            ctx.font = font;
            const m = ctx.measureText(text);
            const glyphH = (m.actualBoundingBoxAscent || 0) + (m.actualBoundingBoxDescent || 0);
            if (glyphH > 0) {
                const er = el.getBoundingClientRect();
                if (er.width && er.height) {
                    const top = er.top + (er.height - glyphH) / 2;
                    r = { top: top, bottom: top + glyphH };
                }
            }
        } catch (e) { r = null; }
    }
    if (!r && typeof Range === 'function' && el.textContent) {
        try {
            const range = document.createRange();
            range.selectNodeContents(el);
            const rects = range.getClientRects();
            for (let i = 0; i < rects.length; i++) {
                const rr = rects[i];
                if (!rr.width || !rr.height) continue;
                if (!r) { r = { top: rr.top, bottom: rr.bottom }; }
                else {
                    if (rr.top < r.top) r.top = rr.top;
                    if (rr.bottom > r.bottom) r.bottom = rr.bottom;
                }
            }
        } catch (e) { r = null; }
    }
    if (!r) {
        const er = el.getBoundingClientRect();
        if (er.width && er.height) r = { top: er.top, bottom: er.bottom };
    }
    return r;
}

/* 在“清除按钮 transform”的前提下量取元素位置（保证幂等、不会震荡） */
function clearTransformMeasure(listBtn, el) {
    const prev = listBtn.style.getPropertyValue('transform');
    const prevPrio = listBtn.style.getPropertyPriority('transform');
    listBtn.style.setProperty('transform', 'none');
    const r = el.getBoundingClientRect();
    if (prev) listBtn.style.setProperty('transform', prev, prevPrio);
    else listBtn.style.removeProperty('transform');
    return r;
}

/* 猫：图案等比放大到名字高度（宽 = 高 × 24/13.9），顶边 = 名字顶边 */
function applyCatAlign(listBtn, cat, ref) {
    if (!ref) return;
    const nameH = ref.nameBottomY - ref.nameTopY;
    if (nameH >= 8) {
        const wPx = Math.max(12, Math.round(nameH * (24 / 13.9) * 10) / 10);
        const hPx = Math.max(12, Math.round(nameH * 10) / 10);
        if (lastCatW === null || Math.abs(wPx - lastCatW) > 0.5 || Math.abs(hPx - lastCatH) > 0.5) {
            forceInline(cat, { width: wPx.toFixed(1) + 'px', height: hPx.toFixed(1) + 'px' });
            lastCatW = wPx;
            lastCatH = hPx;
        }
    }
    const cbr = clearTransformMeasure(listBtn, cat);
    if (!cbr.width || !cbr.height) return;
    const dy = ref.nameTopY - cbr.top;
    if (lastCatDy === null || Math.abs(dy - lastCatDy) > 0.25) {
        forceInline(listBtn, { transform: 'translateY(' + dy.toFixed(2) + 'px)' });
        lastCatDy = dy;
    }
}

/* 纸飞机（导入）：大小 = 名字高度（正方形），底边 = 名字底边 */
function applyImportAlign(importBtn, sp, ref) {
    if (!ref || !importBtn) return;
    const nameH = ref.nameBottomY - ref.nameTopY;
    if (nameH >= 8) {
        const px = Math.max(12, Math.round(nameH * 10) / 10);
        if (lastImportH === null || Math.abs(px - lastImportH) > 0.5) {
            forceInline(sp, { width: px.toFixed(1) + 'px', height: px.toFixed(1) + 'px' });
            lastImportH = px;
        }
    }
    const spr = clearTransformMeasure(importBtn, sp);
    if (!spr.width || !spr.height) return;
    const dy = ref.nameBottomY - spr.bottom;
    if (lastImportDy === null || Math.abs(dy - lastImportDy) > 0.25) {
        forceInline(importBtn, { transform: 'translateY(' + dy.toFixed(2) + 'px)' });
        lastImportDy = dy;
    }
}

/* 小鱼（收纳）：大小 = 名字高度（图案等比，宽 = 高 × 21.5/14.6），中心 = 名字中心 */
function applyMenuAlign(menuBtn, sp, ref) {
    if (!ref || !menuBtn) return;
    const nameH = ref.nameBottomY - ref.nameTopY;
    if (nameH >= 8) {
        const wPx = Math.max(12, Math.round(nameH * (21.5 / 14.6) * 10) / 10);
        const hPx = Math.max(12, Math.round(nameH * 10) / 10);
        if (lastMenuW === null || Math.abs(wPx - lastMenuW) > 0.5 || Math.abs(hPx - lastMenuH) > 0.5) {
            forceInline(sp, { width: wPx.toFixed(1) + 'px', height: hPx.toFixed(1) + 'px' });
            lastMenuW = wPx;
            lastMenuH = hPx;
        }
    }
    const spr = clearTransformMeasure(menuBtn, sp);
    if (!spr.width || !spr.height) return;
    const dy = ref.nameCenterY - (spr.top + spr.height / 2);
    if (lastMenuDy === null || Math.abs(dy - lastMenuDy) > 0.25) {
        forceInline(menuBtn, { transform: 'translateY(' + dy.toFixed(2) + 'px)' });
        lastMenuDy = dy;
    }
}

function alignHeaderControls(wrap) {
    const listBtn = document.getElementById('rm_button_characters');
    const btn = document.getElementById('rm_button_selected_ch');
    const importBtn = document.getElementById('character_import_button');
    const menuBtn = document.getElementById('card-feed-menu-btn');
    if (!listBtn) return;
    ensureCatIcon(listBtn);
    sizeCatIcon(listBtn);
    if (importBtn) ensureImportIcon(importBtn);
    const cat = listBtn.querySelector('.ccg-cat-icon');
    const plane = importBtn && importBtn.querySelector('.ccg-import-icon');
    const fish = menuBtn && menuBtn.querySelector('.ccg-menu-icon');

    if (!wrap) {
        // 列表页：以当前可见角色名的字形框为基准（先清掉详情页遗留的位移，再量真实位置）
        if (btn) forceInline(btn, { transform: 'none' });
        if (btn && btn.style.display !== 'none') {
            const nr = nameBoxRect(btn);
            if (nr && nr.bottom - nr.top > 0) {
                headerAlignRef = {
                    nameTopY: nr.top,
                    nameBottomY: nr.bottom,
                    nameCenterY: nr.top + (nr.bottom - nr.top) / 2,
                    nameH: nr.bottom - nr.top,
                };
            }
        }
        applyCatAlign(listBtn, cat, headerAlignRef);
        if (plane && importBtn && importBtn.style.display !== 'none') {
            applyImportAlign(importBtn, plane, headerAlignRef);
        }
        if (fish && menuBtn && menuBtn.style.display !== 'none') {
            applyMenuAlign(menuBtn, fish, headerAlignRef);
        }
        return;
    }

    // 详情页：优先复用列表页基准（两页图标同一位置、同一大小）；
    // 若没有基准（未经过列表页），退化为与备注文字框对齐
    let ref = headerAlignRef;
    if (!ref && btn && btn.style.display !== 'none') {
        const nr = nameBoxRect(btn);
        if (nr && nr.bottom - nr.top > 0) {
            ref = {
                nameTopY: nr.top,
                nameBottomY: nr.bottom,
                nameCenterY: nr.top + (nr.bottom - nr.top) / 2,
                nameH: nr.bottom - nr.top,
            };
        }
    }
    if (ref) {
        applyCatAlign(listBtn, cat, ref);
        if (headerAlignRef && btn && btn.style.display !== 'none') {
            const nr = baseRect(btn);
            if (nr.width && nr.height) {
                const dyNote = headerAlignRef.nameTopY - nr.top;
                if (lastNoteDy === null || Math.abs(dyNote - lastNoteDy) > 0.25) {
                    forceInline(btn, { transform: 'translateY(' + dyNote.toFixed(2) + 'px)' });
                    lastNoteDy = dyNote;
                }
            }
        }
    }
}

/* 定时自校准兜底：酒馆 fork 异步重绘头部时会覆盖 inline 样式。
   每 1.5 秒按当前页（列表/详情）重新对齐一次；对齐是幂等的——
   位置没变化就不会重写样式，不会引起图标上下跳动。 */
if (typeof setInterval === 'function') {
    setInterval(() => {
        alignHeaderControls(currentHeaderMode === 'detail');
    }, 1500);
}

/* 顶部 导入角色卡 / 收纳（···）按钮：列表页显示，详情（编辑器）页隐藏。
   外链导入已并入收纳菜单，按钮本体始终隐藏（功能由菜单代触发）。 */
function setHeaderButtonsVisible(visible) {
    const ids = ['character_import_button', 'card-feed-menu-btn'];
    for (const id of ids) {
        const el = document.getElementById(id);
        if (!el) continue;
        if (visible) {
            el.style.removeProperty('display');
        } else {
            forceInline(el, { display: 'none' });
        }
    }
    const ext = document.getElementById('external_import_button');
    if (ext) forceInline(ext, { display: 'none' });
    const menu = document.getElementById('card-feed-menu');
    if (menu) menu.classList.remove('open');
}

/* 当前是否处于「角色详情 / 编辑器」页。
   编辑器打开时 ST 仍可能触发 CHARACTER_PAGE_LOADED（例如 Token 重算、列表重绘），
   若此时再套用列表页头部，就会把“角色名 + 导入按钮”短暂刷回顶部，造成备注闪烁。 */
function isEditorOpen() {
    try {
        return document.getElementById('right-nav-panel')?.dataset?.menuType === 'character_edit';
    } catch (e) {
        return false;
    }
}

/* 列表页顶部：三条横线 + 当前角色名 + 导入/外链/更多；搜索框在下面 */
function applyListHeader() {
    if (isEditorOpen()) return; // 编辑器页由 applyEditorHeader 负责，避免互相覆盖
    let ch = null;
    try {
        const ctx = (typeof SillyTavern !== 'undefined' && SillyTavern.getContext)
            ? SillyTavern.getContext()
            : null;
        const cid = ctx && ctx.characterId;
        if (cid !== undefined && cid !== null && cid !== '' && ctx.characters) {
            ch = ctx.characters[cid];
        }
    } catch (e) {
        /* 忽略 */
    }
    setSelectedChLabel(ch ? String(ch.name || '') : '', false);
    setHeaderButtonsVisible(true);
}

/* 角色详情（编辑器）顶部：三条横线 + 角色备注（完整展示，没有备注则隐藏），
   隐藏 导入角色卡 / 外链导入 / 收纳（···）按钮 */
function applyEditorHeader(chid) {
    const ch = characters[chid];
    const note = ch ? String(getNote(ch) || '').trim() : '';
    setSelectedChLabel(note, true);
    setHeaderButtonsVisible(false);
}

/* 把 ST 原生渲染出来的 .character_select 卡全部替换成 ccg-* 卡；
   传 force=true 时，即使已是 ccg 卡，也会按收藏/最近时间重新排序并重绘
   （收藏、编辑保存后都需要 force）。 */
function renderCards(force) {
    const block = document.getElementById('rm_print_characters_block');
    if (!block) return;

    // 第一次：从 ST 原生卡拿 chid；重绘时：从已有的 ccg 卡拿 chid
    const stCards = Array.from(block.querySelectorAll('.character_select'));
    const existing = Array.from(block.querySelectorAll('.ccg-card'));
    if (!stCards.length && !(force && existing.length)) return;

    const seen = new Set();
    const chids = [];
    const pushId = (id) => {
        if (Number.isFinite(id) && !seen.has(id)) {
            seen.add(id);
            chids.push(id);
        }
    };
    stCards.forEach(st => pushId(Number(st.getAttribute('data-chid') || st.dataset.chid)));
    existing.forEach(c => pushId(Number(c.getAttribute('data-chid'))));

    // 非角色块（空状态/返回块/群聊块等）原样保留，追加到网格后面
    const extras = Array.from(block.children).filter(el =>
        !el.classList.contains('character_select') &&
        !el.classList.contains('ccg-grid') &&
        !el.classList.contains('ccg-card'),
    );

    // 让列表块回到“可滚动块”形态，把网格交给我们自己的 .ccg-grid
    forceInline(block, {
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'stretch',
        height: '100%',
        minHeight: '0',
        overflowY: 'auto',
        padding: '0',
        margin: '0',
        boxSizing: 'border-box',
    });

    const grid = document.createElement('div');
    grid.className = 'ccg-grid';
    forceInline(grid, {
        display: 'grid',
        gridTemplateColumns: 'repeat(2, minmax(0px, 1fr))',
        gridAutoRows: 'auto',
        columnGap: '4px',
        rowGap: '4px',
        alignItems: 'start',
        alignContent: 'start',
        justifyContent: 'start',
        width: '100%',
        minWidth: '0',
        margin: '0',
        padding: '4px',
        boxSizing: 'border-box',
    });

    // 排序：收藏最前 → 新导入（还没打开过）其次 → 最后按“最近打开”时间从新到旧
    chids.sort((a, b) => {
        const ka = cardSortKey(a);
        const kb = cardSortKey(b);
        if (ka.fav !== kb.fav) return ka.fav ? -1 : 1;
        if (ka.isNew !== kb.isNew) return ka.isNew ? -1 : 1;
        return kb.time - ka.time;
    });

    for (const chid of chids) {
        const card = buildCcgCard(chid);
        if (card) grid.appendChild(card);
    }

    block.replaceChildren(grid, ...extras);
    applySearch(currentQuery);
}

/* ------------------------------------------------------------------ *
 * 编辑弹窗
 * ------------------------------------------------------------------ */
function openEditDialog(chid) {
    const character = characters[chid];
    if (!character) return;

    const note = getNote(character);
    // 本次编辑的标签工作列表（弹窗胶囊用中性主题色，随机色只用于角色卡列表的圆点）
    const workingTags = getTagsForCharacter(chid).map(t => ({ name: t.name }));

    const overlay = $(`
        <div class="card-feed-dialog-overlay">
            <div class="card-feed-dialog" role="dialog">
                <div class="card-feed-dialog-head">
                    <span class="card-feed-dialog-name">${escapeHtml(character.name)}</span>
                    <button type="button" class="fa-solid fa-xmark card-feed-dialog-close" title="关闭"></button>
                </div>
                <label class="card-feed-dialog-label">标签</label>
                <div class="ccg-dialog-tag-list"></div>
                <div class="ccg-dialog-tag-input-row">
                    <input id="card-feed-dialog-tags" class="text_pole card-feed-dialog-input" type="text" placeholder="输入标签后点添加" autocomplete="off">
                    <button type="button" class="menu_button ccg-dialog-tag-add">添加</button>
                </div>
                <label class="card-feed-dialog-label" for="card-feed-dialog-note">备注（不填则不显示）</label>
                <textarea id="card-feed-dialog-note" class="text_pole card-feed-dialog-input card-feed-dialog-note" rows="4" placeholder="写一句属于这个角色的备注">${escapeHtml(note)}</textarea>
                <div class="card-feed-dialog-foot">
                    <button type="button" class="menu_button card-feed-open-editor">打开酒馆编辑器</button>
                    <div class="flex1"></div>
                    <button type="button" class="menu_button card-feed-dialog-cancel">取消</button>
                    <button type="button" class="menu_button card-feed-dialog-save">保存</button>
                </div>
            </div>
        </div>
    `);

    // 弹窗必须放进“角色管理面板”内部（而不是 append 到 body）。
    // 根因：ST 在 $('html') 上绑了 touchstart/mousedown，会把“点在打开中的抽屉之外”判定为
    // 关闭抽屉；append 到 body 的弹窗正好在抽屉外，一点按钮就把角色面板关掉、跳回聊天。
    const host = document.getElementById('rm_characters_block');
    if (!host) return;
    forceInline(host, { position: 'relative' });
    host.appendChild(overlay[0]);

    // 遮罩层和弹窗本体的静态样式统一由 style.css 提供，不再重复 inline 强写
    const tagListEl = overlay[0].querySelector('.ccg-dialog-tag-list');
    const tagInputEl = overlay[0].querySelector('#card-feed-dialog-tags');

    function renderTagChips() {
        tagListEl.innerHTML = '';
        if (!workingTags.length) {
            const empty = document.createElement('div');
            empty.className = 'ccg-dialog-tag-empty';
            empty.textContent = '还没有标签';
            tagListEl.appendChild(empty);
            return;
        }
        workingTags.forEach((t, i) => {
            const chip = document.createElement('span');
            chip.className = 'ccg-dialog-tag';
            const nameEl = document.createElement('span');
            nameEl.className = 'ccg-dialog-tag-name';
            nameEl.textContent = t.name;
            const x = document.createElement('button');
            x.type = 'button';
            x.className = 'ccg-dialog-tag-x fa-solid fa-xmark';
            x.setAttribute('aria-label', '删除标签 ' + t.name);
            x.addEventListener('click', (ev) => {
                ev.preventDefault();
                ev.stopPropagation();
                workingTags.splice(i, 1);
                renderTagChips();
            });
            chip.append(nameEl, x);
            tagListEl.appendChild(chip);
        });
    }

    function addTagsFromInput() {
        const raw = String(tagInputEl.value || '').trim();
        if (!raw) return;
        const parts = raw.split(/[,，]/).map(s => s.trim()).filter(Boolean);
        for (const p of parts) {
            if (!workingTags.some(t => eqCI(t.name, p))) {
                workingTags.push({ name: p });
            }
        }
        tagInputEl.value = '';
        renderTagChips();
    }

    renderTagChips();

    // 阻止 touchstart/mousedown 冒泡到 html，直接斩断 ST“点击抽屉外部就收起抽屉”的判定
    overlay.on('touchstart mousedown pointerdown', (e) => {
        e.stopPropagation();
    });

    overlay.find('.ccg-dialog-tag-add').on('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        addTagsFromInput();
        $(tagInputEl).trigger('focus');
    });
    $(tagInputEl).on('keydown', (e) => {
        if (e.key === 'Enter' && !e.isComposing) {
            e.preventDefault();
            addTagsFromInput();
        }
    });

    // 关闭弹窗时先禁用指针事件、再延迟移除，吞掉手机端“点掉弹窗后落到底下卡片”的幽灵点击
    const close = () => {
        overlay.css('pointer-events', 'none');
        setTimeout(() => overlay.remove(), 80);
    };

    overlay.on('click', (e) => {
        if (e.target === overlay[0]) close();
    });
    overlay.find('.card-feed-dialog-close, .card-feed-dialog-cancel').on('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        close();
    });
    overlay.find('.card-feed-open-editor').on('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        close();
        try {
            setCharacterId(chid);
            select_selected_character(chid);
        } catch (err) {
            console.error('[card-gallery] 打开酒馆编辑器失败', err);
        }
    });
    overlay.find('.card-feed-dialog-save').on('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        addTagsFromInput();
        const newTags = workingTags.map(t => t.name);
        const noteValue = String(overlay.find('#card-feed-dialog-note').val() ?? '');
        await saveCharacterMeta(chid, newTags, noteValue);
        close();
    });

    $(tagInputEl).trigger('focus');
}

/* ------------------------------------------------------------------ *
 * 保存备注与标签
 * ------------------------------------------------------------------ */
async function saveCharacterMeta(chid, newTagNames, newNote) {
    const character = characters[chid];
    if (!character) return;

    // 1) 备注：存到扩展设置，立即保存
    getNotesStore()[character.avatar] = newNote;
    saveSettingsDebounced();

    // 2) 标签：写回酒馆标签系统
    setCharacterTags(chid, newTagNames);

    // 3) 重新渲染列表，并定位回这张卡（不再跳到最上面）
    try {
        await printCharacters(true);
    } catch (e) {
        console.warn('[card-gallery] 重新渲染失败', e);
    }
    renderCards(true);
    setTimeout(() => scrollToCard(chid), 80);

    // 若正在编辑该角色，顶部备注同步更新
    if (isEditorOpen()) {
        applyEditorHeader(chid);
    }
}

function setCharacterTags(chid, newTagNames) {
    const character = characters[chid];
    if (!character) return;

    const key = character.avatar;
    const currentIds = (tag_map[key] || []).slice();
    const current = currentIds.map(id => tags.find(t => t.id === id)).filter(Boolean);

    // 需要删除的标签：当前有、新列表没有
    const removeSet = new Set(
        current.filter(t => !newTagNames.some(n => eqCI(n, t.name))).map(t => t.id),
    );

    let ids = currentIds.filter(id => !removeSet.has(id));

    for (const name of newTagNames) {
        const existing = current.find(t => eqCI(t.name, name));
        if (existing && !removeSet.has(existing.id)) continue; // 保持不变

        let tag = tags.find(t => eqCI(t.name, name));
        if (!tag) {
            tag = {
                id: uuid(),
                name,
                folder_type: 'NONE',
                filter_state: 'UNDEFINED',
                sort_order: Math.max(0, ...tags.map(t => t.sort_order)) + 1,
                is_hidden_on_character_card: false,
                color: '',
                color2: '',
                create_date: Date.now(),
            };
            tags.push(tag);
        }
        if (!ids.includes(tag.id)) ids.push(tag.id);
    }

    tag_map[key] = ids;

    // 同步到角色卡 data.tags，下次在酒馆里保存角色卡时会一并写入
    if (character.data) {
        character.data.tags = newTagNames.slice();
    }

    saveSettingsDebounced();
}

/* ------------------------------------------------------------------ *
 * 每页数量：隐藏分页后，尽量让所有角色在一页内渲染
 * ------------------------------------------------------------------ */
function ensureLargePageSize() {
    try {
        if (String(accountStorage.getItem(PER_PAGE_KEY)) !== LARGE_PAGE_SIZE) {
            accountStorage.setItem(PER_PAGE_KEY, LARGE_PAGE_SIZE);
            return true;
        }
    } catch (e) {
        console.warn('[card-gallery] 设置每页数量失败', e);
    }
    return false;
}

/* ------------------------------------------------------------------ *
 * 启动
 * ------------------------------------------------------------------ */
jQuery(() => {
    // 每一步都单独兜底：某一步出错，不影响其它界面改造继续执行
    const errors = [];
    const safe = (label, fn) => {
        try {
            fn();
        } catch (e) {
            const msg = (e && e.message) ? e.message : String(e);
            errors.push(label + '：' + msg);
            console.error('[character-card-gallery] ' + label, e);
        }
    };

    // 1) 读取设置
    safe('设置', loadSettings);

    // 2) 关闭酒馆原生网格视图，避免卡片比例/文字被压缩
    safe('关闭原生网格', disableNativeGrid);

    // 3) 顶部工具栏：只留 导入角色卡 + 外链导入，其余收进“更多”
    safe('工具栏', buildHeader);

    // 4) 卡片点击：选角色 / 打开编辑弹窗 / 收藏（ST 原生 click 只绑定在 .character_select 上）
    safe('卡片点击', () => {
        $(document).on('click', '.ccg-card', async function (e) {
            if (e.target.closest('.ccg-edit, .ccg-fav')) return;
            const id = Number(this.getAttribute('data-chid'));
            if (!Number.isFinite(id)) return;
            try {
                setActiveCharacter(id);
                setActiveGroup(null);
                saveSettingsDebounced();
                await selectCharacterById(id);
            } catch (err) {
                console.error('[character-card-gallery] 选择角色失败', err);
            }
        });
        $(document).on('click', '.ccg-edit', function (e) {
            e.stopPropagation();
            e.preventDefault();
            const card = this.closest('.ccg-card');
            const id = Number(card && card.getAttribute('data-chid'));
            if (Number.isFinite(id)) openEditDialog(id);
        });
        $(document).on('click', '.ccg-fav', function (e) {
            e.stopPropagation();
            e.preventDefault();
            const card = this.closest('.ccg-card');
            const id = Number(card && card.getAttribute('data-chid'));
            if (Number.isFinite(id)) toggleFav(id);
        });
    });

    // 5) 立即重构一次（若角色列表已渲染）
    safe('卡片重构', renderCards);

    // 6) 角色列表每次重绘后自动重新重构，并把顶部恢复为“角色名 + 导入/外链/更多”
    safe('重绘监听', () => {
        eventSource.on(event_types.CHARACTER_PAGE_LOADED, () => {
            disableNativeGrid();
            renderCards();
            applyListHeader();
        });
    });

    // 6.5) 角色详情（编辑器）打开时，顶部显示角色备注、隐藏导入/外链/更多
    safe('编辑器顶部备注', () => {
        eventSource.on(event_types.CHARACTER_EDITOR_OPENED, (chid) => {
            // 延后一帧，等 ST 把名字写完再覆盖成备注
            setTimeout(() => applyEditorHeader(chid), 0);
        });
    });

    // 7) 兜底：列表 DOM 变化时重新重构
    safe('DOM监听', () => {
        const block = document.querySelector('#rm_print_characters_block');
        if (block) {
            let timer = null;
            const observer = new MutationObserver(() => {
                clearTimeout(timer);
                timer = setTimeout(() => renderCards(), 80);
            });
            observer.observe(block, { childList: true });
        }
    });

    // 8) 每页数量：延后执行，避免启动时与其它扩展的初始化冲突
    safe('每页数量', () => {
        if (ensureLargePageSize()) {
            setTimeout(() => {
                printCharacters(true).catch(e => console.warn('[character-card-gallery] 重绘失败', e));
            }, 300);
        }
    });

    // 8.5) 根据当前所在页面初始化顶部按钮显示状态（若插件加载时已在编辑器里）
    safe('顶部状态初始化', () => {
        if (isEditorOpen()) {
            const ctx = (typeof SillyTavern !== 'undefined' && SillyTavern.getContext)
                ? SillyTavern.getContext()
                : null;
            applyEditorHeader(ctx && ctx.characterId);
        } else {
            applyListHeader();
        }
    });

    // 9) 启动错误只写入控制台
    if (errors.length) {
        console.error('[character-card-gallery] 启动出错', errors);
    }
});

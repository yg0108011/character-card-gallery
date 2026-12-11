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
const VERSION = '2.10.0';
const PER_PAGE_KEY = 'Characters_PerPage';
const LARGE_PAGE_SIZE = '1000';

const defaultSettings = {
    /** 用户自定义的角色备注，key 为角色头像文件名 */
    notes: {},
    /** 本插件的收藏集合，key 为角色头像文件名，value 为 true */
    favorites: {},
};

let currentQuery = '';

/* 最近一次在「角色管理」页可见时捕获的诊断快照（扩展页里角色面板会被隐藏，测不到尺寸） */
let diagSnapshot = null;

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
    return character.fav === true || character.fav === 'true' || character.fav == 'true';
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

    // 1.5) 把 导入角色卡 / 外链导入 也移到顶部那一行，紧跟在“厉承修”后面（搜索框上面）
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

    // 3) “更多”按钮：只保留 导入角色卡 + 外链导入，其余按钮收进菜单
    if (!$('#card-feed-menu-btn').length) {
        const btn = $('<button>', {
            id: 'card-feed-menu-btn',
            type: 'button',
            class: 'card-feed-menu-btn fa-solid fa-ellipsis',
            title: '更多',
        });
        const menu = $('<div>', { id: 'card-feed-menu', class: 'card-feed-menu' });

        // 菜单稍后插到“···”按钮后面（见下方），这样展开时正好紧贴在顶部按钮行之下

        // 收纳项：点按直接触发对应原生按钮（按钮保持原位，只隐藏，不移动 → 不跳页）
        const menuItems = [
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

        // “更多”放在“外链导入”旁边，菜单紧跟其后（展开时紧贴顶部按钮行下方）
        $('#external_import_button').after(btn, menu);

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
/* 用 inline + !important 强写样式：优先级最高，任何主题 / 其它扩展都盖不过 */
function forceInline(el, styles) {
    if (!el) return;
    for (const [k, v] of Object.entries(styles)) {
        el.style.setProperty(k, v, 'important');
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

    // 收藏按钮：左上角，默认隐形，按下/聚焦时才显示（已收藏用实心星）
    const fav = isFav(chid);
    const favBtn = document.createElement('button');
    favBtn.type = 'button';
    favBtn.className = fav
        ? 'ccg-fav ccg-fav-on fa-solid fa-star'
        : 'ccg-fav fa-regular fa-star';
    favBtn.title = fav ? '取消收藏' : '收藏';
    favBtn.setAttribute('aria-label', fav ? '取消收藏' : '收藏');

    card.append(media, edit, favBtn);
    styleCcgCard(card, media, img, overlay);
    return card;
}

function styleCcgCard(card, media, img, overlay) {
    // 卡片本体：普通块，高度完全由图片决定（文字是叠在图片上的绝对层，不占高度）
    // 外圈不做边框 / 底色，只保留图片本身的圆角，视觉上就是“一张图”。
    forceInline(card, {
        display: 'block',
        position: 'relative',
        width: '100%',
        minWidth: '0',
        maxWidth: '100%',
        height: 'auto',
        margin: '0',
        padding: '0',
        overflow: 'hidden',
        borderRadius: '14px',
        boxSizing: 'border-box',
        border: 'none',
        background: 'transparent',
        cursor: 'pointer',
    });

    forceInline(media, {
        display: 'block',
        position: 'relative',
        width: '100%',
        height: 'auto',
        margin: '0',
        padding: '0',
        overflow: 'hidden',
        background: 'transparent',
    });

    // 图片：宽度撑满列宽，高度按原始比例自动展开 → 完整显示、不裁切、不变形
    forceInline(img, {
        display: 'block',
        width: '100%',
        height: 'auto',
        maxWidth: '100%',
        minWidth: '0',
        margin: '0',
        padding: '0',
        border: 'none',
        outline: 'none',
        boxShadow: 'none',
        background: 'transparent',
    });

    // 文字层：绝对定位在图片底部，带从下往上的渐变遮罩，保证任何图片上都能看清
    forceInline(overlay, {
        position: 'absolute',
        left: '0',
        right: '0',
        bottom: '0',
        zIndex: '1',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'stretch',
        gap: '4px',
        width: '100%',
        margin: '0',
        padding: '56px 10px 10px 10px',
        boxSizing: 'border-box',
        background: 'linear-gradient(to top, rgba(0,0,0,0.82) 0%, rgba(0,0,0,0.45) 55%, rgba(0,0,0,0) 100%)',
    });
}

/* 排序键：收藏优先；最近聊天时间优先于导入时间 */
function cardSortKey(chid) {
    const c = characters[chid];
    if (!c) return { fav: false, time: 0 };
    const time = Number(c.date_last_chat) || Number(c.create_date) || 0;
    return { fav: isFav(chid), time };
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
        columnGap: '8px',
        rowGap: '8px',
        alignItems: 'start',
        alignContent: 'start',
        justifyContent: 'start',
        width: '100%',
        minWidth: '0',
        margin: '0',
        padding: '8px',
        boxSizing: 'border-box',
    });

    // 排序：收藏优先；收藏组与非收藏组内部按“最近聊天时间，否则导入时间”从新到旧
    chids.sort((a, b) => {
        const ka = cardSortKey(a);
        const kb = cardSortKey(b);
        if (ka.fav !== kb.fav) return ka.fav ? -1 : 1;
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

    // 遮罩层铺满整个角色面板，用 flex 把弹窗本体重心居中（面板有确定的 100% 高度，居中稳定）
    forceInline(overlay[0], {
        position: 'absolute',
        top: '0',
        left: '0',
        right: '0',
        bottom: '0',
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: '100001',
        background: 'rgba(0, 0, 0, 0.55)',
        padding: '16px',
        boxSizing: 'border-box',
    });
    const dialogBox = overlay[0].querySelector('.card-feed-dialog');
    forceInline(dialogBox, {
        position: 'relative',
        width: 'min(420px, 100%)',
        maxWidth: '100%',
        maxHeight: '100%',
        minHeight: '0',
        overflowY: 'auto',
        boxSizing: 'border-box',
    });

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
 * 诊断：测量关键元素与卡片尺寸，便于在手机端排查显示问题
 * ------------------------------------------------------------------ */
function runDiagnostics() {
    const lines = [];
    let problem = false;
    const add = (label, value, isProblem) => {
        lines.push(label + '：' + value);
        if (isProblem) problem = true;
    };
    /* 输出实际运行时的 computed style，相当于“看代码现在是怎么算的” */
    const css = (el, props) => {
        if (!el) return '元素不存在';
        const s = getComputedStyle(el);
        return props.map(p => p + '=' + (s[p] || '')).join('  ');
    };

    const block = document.getElementById('rm_print_characters_block');
    const grid = block ? block.querySelector('.ccg-grid') : null;
    const cards = grid ? Array.from(grid.querySelectorAll('.ccg-card')) : [];
    const visible = cards.filter(c => {
        const r = c.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
    });
    const listVisible = visible.length > 0;

    add('列表可见性', listVisible ? '可见（已采到卡片真实尺寸）' : '隐藏/未渲染（测不到尺寸）', !listVisible);

    const nativeCards = block ? block.querySelectorAll('.character_select').length : 0;
    add('未接管原生卡', nativeCards ? nativeCards + ' 张（异常：重构未生效）' : '0 张（正常）', nativeCards > 0);

    add('原生网格', document.body.classList.contains('charListGrid') ? '开（异常）' : '关（正常）', document.body.classList.contains('charListGrid'));

    const required = [
        'rm_characters_block', 'rm_print_characters_block', 'rm_button_bar',
        'rm_button_selected_ch', 'character_import_button', 'external_import_button',
    ];
    const missing = required.filter(id => !document.getElementById(id));
    add('缺少元素', missing.length ? missing.join(',') : '无', missing.length > 0);

    if (grid) {
        add('网格CSS', css(grid, ['display', 'gridTemplateColumns', 'gridAutoRows', 'gap', 'alignItems', 'alignContent', 'padding']), false);
        add('网格尺寸', grid.offsetWidth + '×' + grid.offsetHeight, false);
    }

    add('卡片总数', cards.length + ' 张', cards.length === 0);
    add('可见卡片', visible.length + ' / ' + cards.length + ' 张', cards.length > 0 && visible.length === 0);

    // 重叠详情：列出哪些卡片在互相重叠
    const overlaps = [];
    for (let i = 0; i < visible.length; i++) {
        for (let j = i + 1; j < visible.length; j++) {
            const a = visible[i].getBoundingClientRect();
            const b = visible[j].getBoundingClientRect();
            const ix = Math.min(a.right, b.right) - Math.max(a.left, b.left);
            const iy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
            if (ix > 2 && iy > 2) overlaps.push({ i, j, ix, iy });
        }
    }
    add('卡片重叠', overlaps.length ? overlaps.length + ' 对（异常）' : '无重叠（正常）', overlaps.length > 0);
    for (const o of overlaps.slice(0, 10)) {
        const ni = visible[o.i].querySelector('.ccg-name')?.textContent || ('卡' + (o.i + 1));
        const nj = visible[o.j].querySelector('.ccg-name')?.textContent || ('卡' + (o.j + 1));
        add('  重叠对', ni + ' ↔ ' + nj + '：重叠 ' + Math.round(o.ix) + '×' + Math.round(o.iy) + 'px', true);
    }

    if (visible.length) {
        const first = visible[0];
        const r = first.getBoundingClientRect();
        add('首卡CSS', css(first, ['display', 'position', 'width', 'height', 'overflow', 'margin', 'padding', 'border', 'boxSizing']), false);
        add('首卡尺寸', Math.round(r.width) + '×' + Math.round(r.height), false);

        const img = first.querySelector('.ccg-img');
        if (img) {
            add('图片CSS', css(img, ['display', 'width', 'height', 'maxWidth', 'border', 'boxShadow']), false);
            add('图片自然尺寸', (img.naturalWidth || '?') + '×' + (img.naturalHeight || '?'), false);
            const ir = img.getBoundingClientRect();
            add('图片渲染尺寸', Math.round(ir.width) + '×' + Math.round(ir.height), ir.width <= 0 || ir.height <= 0);
            const src = img.getAttribute('src') || '';
            add('图片来源', src.indexOf('/characters/') === 0 ? '原始大图' : (src ? '非原图' : '无src'), false);
        } else {
            add('头像图片', '缺失', true);
        }

        const overlay = first.querySelector('.ccg-overlay');
        add('文字层CSS', css(overlay, ['display', 'flexDirection', 'position', 'width', 'padding', 'background', 'zIndex']), false);

        // 前 6 张卡片的绝对坐标，便于判断行高是否等于卡片高度
        for (let i = 0; i < Math.min(6, visible.length); i++) {
            const c = visible[i];
            const rr = c.getBoundingClientRect();
            const name = c.querySelector('.ccg-name')?.textContent || ('卡' + (i + 1));
            add('卡片' + (i + 1) + '坐标', name + ' top=' + Math.round(rr.top) + ' left=' + Math.round(rr.left) + ' ' + Math.round(rr.width) + '×' + Math.round(rr.height), false);
        }
    }

    add('已重构卡片', document.querySelectorAll('#rm_print_characters_block .ccg-card').length + ' 张', false);

    return { lines, problem, listVisible };
}

/* ------------------------------------------------------------------ *
 * 扩展程序面板：把插件名和“诊断”按钮注入到「扩展程序」设置面板
 * ------------------------------------------------------------------ */
function injectSettingsPanel() {
    if (document.getElementById('ccg-settings-panel')) return true;
    const host = document.getElementById('extensions_settings') || document.getElementById('extensions_settings2');
    if (!host) return false;

    const panel = $(`
        <div id="ccg-settings-panel" class="extension_container">
            <div class="inline-drawer wide100p">
                <div class="inline-drawer-toggle inline-drawer-header">
                    <b>角色卡画廊</b>
                    <span class="ccg-settings-version">v${VERSION}</span>
                    <div class="fa-solid fa-circle-chevron-down inline-drawer-icon down"></div>
                </div>
                <div class="inline-drawer-content">
                    <div class="ccg-settings-row">
                        <button id="ccg-run-diag" type="button" class="menu_button">
                            <i class="fa-solid fa-stethoscope"></i> 运行诊断
                        </button>
                    </div>
                    <div id="ccg-diag-result" class="ccg-diag-result"></div>
                </div>
            </div>
        </div>
    `);
    panel.appendTo(host);
    $('#ccg-run-diag').on('click', renderDiagnosticReport);
    return true;
}

function renderDiagnosticReport() {
    const box = document.getElementById('ccg-diag-result');
    if (!box) return;
    let live;
    try {
        live = runDiagnostics();
    } catch (e) {
        box.innerHTML = '<div class="ccg-diag-error">诊断失败：' + escapeHtml(String((e && e.message) || e)) + '</div>';
        return;
    }

    let use = live;
    let note = '';
    // 扩展页里角色面板是隐藏的，尺寸/重叠测不到 → 回退到最近一次在角色页捕获的数据
    if (!live.listVisible && diagSnapshot) {
        use = { lines: diagSnapshot.lines, problem: diagSnapshot.problem };
        note = '（角色面板当前隐藏，下面是最近一次在角色页捕获的数据：' + diagSnapshot.time.toLocaleTimeString() + '）';
    }

    const title = use.problem ? '⚠️ 发现异常，请对照下面项目检查' : '✅ 一切正常';
    const items = use.lines.map(l => '<div class="ccg-diag-line">' + escapeHtml(l) + '</div>').join('');
    box.innerHTML =
        '<div class="ccg-diag-head ' + (use.problem ? 'ccg-diag-bad' : 'ccg-diag-ok') + '">' + title + '</div>' +
        '<div class="ccg-diag-time">' + new Date().toLocaleTimeString() + ' · v' + VERSION + (note ? ' ' + escapeHtml(note) : '') + '</div>' +
        items;
}

/* 在角色管理页可见时抓取诊断快照（图片加载前/中/后各一次），供扩展页查看 */
function captureDiagnostics() {
    try {
        const r = runDiagnostics();
        // 只在“列表真实可见”时更新快照，避免把可用结果覆盖成“0×0”
        if (r.listVisible || !diagSnapshot) {
            diagSnapshot = { lines: r.lines, problem: r.problem, time: new Date() };
        }
    } catch (e) {
        console.warn('[character-card-gallery] 捕获诊断失败', e);
    }
}

/* 若面板已打开，重绘后自动刷新诊断结果，方便实时排查 */
function refreshDiagnosticReport() {
    if (document.getElementById('ccg-run-diag')) {
        renderDiagnosticReport();
    }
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

    // 6) 角色列表每次重绘后自动重新重构，并抓取诊断快照
    safe('重绘监听', () => {
        eventSource.on(event_types.CHARACTER_PAGE_LOADED, () => {
            disableNativeGrid();
            renderCards();
            refreshDiagnosticReport();
            // 图片加载前/中/后各抓一次，扩展页“运行诊断”会展示最近一次
            setTimeout(captureDiagnostics, 400);
            setTimeout(captureDiagnostics, 1200);
            setTimeout(captureDiagnostics, 2500);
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

    // 8) 诊断轮询：只要角色列表真实可见，就持续更新快照（解决“面板可见性”判据在安卓宿主不可靠的问题）
    safe('诊断轮询', () => {
        setInterval(() => {
            try {
                const r = runDiagnostics();
                if (r.listVisible) {
                    diagSnapshot = { lines: r.lines, problem: r.problem, time: new Date() };
                }
            } catch (e) {
                /* 忽略 */
            }
        }, 800);
    });

    // 9) 每页数量：延后执行，避免启动时与其它扩展的初始化冲突
    safe('每页数量', () => {
        if (ensureLargePageSize()) {
            setTimeout(() => {
                printCharacters(true).catch(e => console.warn('[character-card-gallery] 重绘失败', e));
            }, 300);
        }
    });

    // 10) 把“角色卡画廊 + 诊断按钮”注入到扩展程序设置面板
    safe('扩展程序面板', () => {
        let tries = 0;
        const tryInject = () => {
            if (injectSettingsPanel()) return;
            if (++tries < 40) setTimeout(tryInject, 400);
        };
        tryInject();
    });

    // 11) 启动错误只写入控制台；如需查看，可在扩展程序面板点“运行诊断”
    if (errors.length) {
        console.error('[character-card-gallery] 启动出错', errors);
    }
});

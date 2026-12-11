/**
 * 酒馆角色卡画廊插件
 * ===================
 * 作用：不额外生成界面，直接改造 SillyTavern「角色管理」面板中的角色卡列表：
 *   1. 保留顶部“酒馆按钮”（当前角色名）+ 搜索框 + 导入角色卡 / 外链导入 两个按钮；
 *   2. 其余按钮（新建 / 群聊 / 收藏 / 标签 / 文件夹等）收进“更多”按钮，点按不跳页；
 *   3. 隐藏排序框、搜索图标、原生搜索栏、分页条；
 *   4. 把角色卡改成两列大图卡片：完整展示角色头像，底部依次为 标签 / 名字 / 备注，
 *      右上角有一个悬浮时出现的隐形编辑按钮，可编辑标签、备注；
 *   5. 颜色、字体、字号全部使用酒馆主题变量，跟随酒馆美化。
 */

import {
    eventSource,
    event_types,
    characters,
    saveSettingsDebounced,
    printCharacters,
    select_selected_character,
    setCharacterId,
} from '../../../../script.js';
import { extension_settings } from '../../../../scripts/extensions.js';
import { tags, tag_map } from '../../../../scripts/tags.js';
import { accountStorage } from '../../../../scripts/util/AccountStorage.js';

console.log('[character-card-gallery] 模块已开始加载');

const extensionName = 'character-card-gallery';
const VERSION = '2.1.0';
const PER_PAGE_KEY = 'Characters_PerPage';
const LARGE_PAGE_SIZE = '1000';

const defaultSettings = {
    /** 用户自定义的角色备注，key 为角色头像文件名 */
    notes: {},
};

let currentQuery = '';

/* 头像原图尺寸缓存：avatar 文件名 → {w,h}。
   用于给 <img> 写入 width/height 属性，让浏览器在图片加载前就按正确比例预留高度，
   避免“缩略图→原图”异步撑开导致网格行高计算错误、角色卡互相堆叠。 */
const avatarDimsCache = new Map();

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
    // 1) 把“林复”（当前角色名）挪到按钮栏最前面，与 导入角色卡/外链导入 同一排
    const selectedCh = document.getElementById('rm_button_selected_ch');
    const buttonBar = document.getElementById('rm_button_bar');
    if (selectedCh && buttonBar && selectedCh.parentElement !== buttonBar) {
        buttonBar.prepend(selectedCh);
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

        // 菜单作为按钮栏里的正常流元素（相对布局，不做 fixed/绝对定位），展开时换行显示在按钮栏下方
        menu.appendTo('#rm_button_bar');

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

        // “更多”放在“外链导入”旁边
        $('#external_import_button').after(btn);

        // 只隐藏要收纳的原生按钮（保持原位，功能仍可用）
        $('#rm_button_create, #rm_button_group_chats').hide();
        $('#character_sort_order, #rm_button_search, #form_character_search_form').hide();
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

    $('#rm_print_characters_block .character_select').each(function () {
        const card = $(this);
        const chid = Number(card.attr('data-chid'));
        const character = characters[chid];
        if (!character) return;

        if (!q) {
            card.removeClass('card-feed-search-hide');
            return;
        }

        const name = String(character.name || '').toLowerCase();
        const tagNames = getTagsForCharacter(chid).map(t => String(t.name || '').toLowerCase());
        const matched = name.includes(q) || tagNames.some(n => n.includes(q));
        card.toggleClass('card-feed-search-hide', !matched);
    });
}

/* ------------------------------------------------------------------ *
 * 卡片装饰
 * ------------------------------------------------------------------ */
function ensureCardNote(card) {
    const chid = Number(card.attr('data-chid'));
    const character = characters[chid];
    const noteEl = card.find('.ch_description');
    if (!character || !noteEl.length) {
        card.removeClass('card-feed-has-note');
        return;
    }
    const note = getNote(character).trim();
    if (note) {
        noteEl.text(note);
        card.addClass('card-feed-has-note');
    } else {
        noteEl.text('');
        card.removeClass('card-feed-has-note');
    }
}

function ensureEditButton(card) {
    if (card.find('.card-feed-edit').length) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'card-feed-edit fa-solid fa-pen';
    btn.title = '编辑标签 / 备注';
    btn.setAttribute('aria-label', '编辑标签 / 备注');
    btn.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
        const chid = Number(card.attr('data-chid'));
        openEditDialog(chid);
    });
    // 编辑按钮放在名字同一排（正常流），不使用绝对定位
    const nameBlock = card.find('.character_name_block');
    if (nameBlock.length) nameBlock.append(btn);
    else card[0].appendChild(btn);
}

function decorateCards() {
    const block = document.querySelector('#rm_print_characters_block');
    if (!block) return;
    block.querySelectorAll('.character_select').forEach((el) => {
        const card = $(el);
        card.addClass('card-feed-item');
        ensureCardNote(card);
        ensureEditButton(card);

        // 头像改用原始大图（酒馆缩略图是方形裁切，导致无法全图展示）
        const chid = Number(card.attr('data-chid'));
        const character = characters[chid];
        const full = getFullAvatarUrl(character);
        if (full) {
            const img = card.find('.avatar img');
            if (img.length) {
                // 给 <img> 写 width/height 属性：浏览器据此在图片加载前就按比例预留高度，
                // 网格行高从一开始就是正确的，图片加载后不再“撑开→重新排版→堆叠”。
                const known = avatarDimsCache.get(character.avatar);
                const dims = known || { w: 512, h: 768 }; // 兜底 2:3
                if (!img.attr('width') || !known) img.attr('width', dims.w);
                if (!img.attr('height') || !known) img.attr('height', dims.h);

                if (img.attr('src') !== full) {
                    img.attr('src', full);
                    img.removeAttr('loading');
                    img.attr('decoding', 'async');
                }

                // 图片加载后记录真实尺寸，下次渲染直接写正确比例
                img.off('load.ccg-dim').on('load.ccg-dim', function () {
                    const nw = this.naturalWidth;
                    const nh = this.naturalHeight;
                    if (!nw || !nh) return;
                    const prev = avatarDimsCache.get(character.avatar);
                    if (!prev || prev.w !== nw || prev.h !== nh) {
                        avatarDimsCache.set(character.avatar, { w: nw, h: nh });
                        // 就地修正比例，浏览器会重新计算高度；仅在比例确实变化时才触发
                        $(this).attr('width', nw).attr('height', nh);
                    }
                });
            }
        }
    });
    applySearch(currentQuery);
}

/* ------------------------------------------------------------------ *
 * 编辑弹窗
 * ------------------------------------------------------------------ */
function openEditDialog(chid) {
    const character = characters[chid];
    if (!character) return;

    const note = getNote(character);
    const currentTags = getTagsForCharacter(chid).map(t => t.name);

    const overlay = $(`
        <div class="card-feed-dialog-overlay">
            <div class="card-feed-dialog" role="dialog">
                <div class="card-feed-dialog-head">
                    <span class="card-feed-dialog-name">${escapeHtml(character.name)}</span>
                    <button type="button" class="fa-solid fa-xmark card-feed-dialog-close" title="关闭"></button>
                </div>
                <label class="card-feed-dialog-label" for="card-feed-dialog-tags">标签（用逗号分隔，不填则不显示）</label>
                <input id="card-feed-dialog-tags" class="text_pole card-feed-dialog-input" type="text" value="${escapeHtml(currentTags.join(', '))}" placeholder="例如：闷骚, 冷脸萌" autocomplete="off">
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

    $('body').append(overlay);

    const close = () => overlay.remove();

    overlay.on('click', (e) => {
        if (e.target === overlay[0]) close();
    });
    overlay.find('.card-feed-dialog-close, .card-feed-dialog-cancel').on('click', close);
    overlay.find('.card-feed-open-editor').on('click', () => {
        close();
        try {
            setCharacterId(chid);
            select_selected_character(chid);
        } catch (e) {
            console.error('[card-gallery] 打开酒馆编辑器失败', e);
        }
    });
    overlay.find('.card-feed-dialog-save').on('click', async () => {
        const tagValue = String(overlay.find('#card-feed-dialog-tags').val() ?? '');
        const noteValue = String(overlay.find('#card-feed-dialog-note').val() ?? '');
        const newTags = tagValue
            .split(/[,，]/)
            .map(s => s.trim())
            .filter(Boolean)
            .filter((v, i, arr) => arr.findIndex(x => eqCI(x, v)) === i);

        await saveCharacterMeta(chid, newTags, noteValue);
        close();
    });

    overlay.find('#card-feed-dialog-tags').trigger('focus');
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

    // 3) 重新渲染列表
    try {
        await printCharacters(true);
    } catch (e) {
        console.warn('[card-gallery] 重新渲染失败', e);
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

    const gridOn = document.body.classList.contains('charListGrid');
    add('原生网格', gridOn ? '开（异常）' : '关（正常）', gridOn);

    const required = [
        'rm_characters_block', 'rm_print_characters_block', 'rm_button_bar',
        'rm_button_selected_ch', 'character_import_button', 'external_import_button',
    ];
    const missing = required.filter(id => !document.getElementById(id));
    add('缺少元素', missing.length ? missing.join(',') : '无', missing.length > 0);

    const listBlock = document.getElementById('rm_print_characters_block');
    if (listBlock) {
        add('列表CSS', css(listBlock, ['display', 'gridTemplateColumns', 'gridAutoRows', 'gap', 'alignItems', 'alignContent', 'padding', 'overflow']), false);

        const cards = Array.from(listBlock.querySelectorAll('.character_select'));
        const visible = [];
        for (const c of cards) {
            const r = c.getBoundingClientRect();
            if (r.width > 0 && r.height > 0) visible.push({ el: c, r });
        }
        add('可见卡片', visible.length + ' 张', visible.length === 0);

        // 重叠详情：列出哪些卡片在互相重叠
        const overlaps = [];
        for (let i = 0; i < visible.length; i++) {
            for (let j = i + 1; j < visible.length; j++) {
                const a = visible[i].r;
                const b = visible[j].r;
                const ix = Math.min(a.right, b.right) - Math.max(a.left, b.left);
                const iy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
                if (ix > 2 && iy > 2) overlaps.push({ i, j, ix, iy, a, b });
            }
        }
        add('卡片重叠', overlaps.length ? overlaps.length + ' 对（异常）' : '无重叠（正常）', overlaps.length > 0);
        for (const o of overlaps.slice(0, 8)) {
            const ni = o.a.el.querySelector('.ch_name')?.textContent || ('卡' + (o.i + 1));
            const nj = o.b.el.querySelector('.ch_name')?.textContent || ('卡' + (o.j + 1));
            add('  重叠对', ni + ' ↔ ' + nj + '：重叠 ' + Math.round(o.ix) + '×' + Math.round(o.iy) + 'px', true);
        }

        if (visible.length) {
            const first = visible[0].el;
            const r = visible[0].r;
            add('首卡CSS', css(first, ['display', 'position', 'width', 'height', 'minHeight', 'maxHeight', 'overflow', 'margin', 'padding', 'border', 'boxSizing']), false);
            add('首卡渲染尺寸', Math.round(r.width) + '×' + Math.round(r.height), r.width <= 0 || r.height <= 0);

            const av = first.querySelector(':scope > .avatar') || first.querySelector('.avatar');
            add('头像CSS', css(av, ['display', 'width', 'height', 'minHeight', 'flex', 'position', 'padding', 'overflow', 'alignSelf']), false);

            const img = first.querySelector('.avatar img');
            if (img) {
                add('图片CSS', css(img, ['display', 'width', 'height', 'maxWidth', 'objectFit', 'objectPosition', 'position']), false);
                add('图片自然尺寸', (img.naturalWidth || '?') + '×' + (img.naturalHeight || '?'), false);
                add('图片width/height属性', (img.getAttribute('width') || '?') + '×' + (img.getAttribute('height') || '?'), false);
                const ir = img.getBoundingClientRect();
                add('图片渲染尺寸', Math.round(ir.width) + '×' + Math.round(ir.height), ir.width <= 0 || ir.height <= 0);
                const src = img.getAttribute('src') || '';
                const isFull = src.indexOf('/characters/') === 0;
                add('图片来源', isFull ? '原始大图' : '缩略图', !isFull);
            } else {
                add('头像图片', '缺失', true);
            }

            const cont = first.querySelector('.character_select_container');
            add('文字区CSS', css(cont, ['display', 'flexDirection', 'flexWrap', 'width', 'position', 'padding', 'boxSizing']), false);

            // 前 6 张卡片的绝对坐标，便于判断行高是否等于卡片高度
            for (let i = 0; i < Math.min(6, visible.length); i++) {
                const c = visible[i];
                const name = c.el.querySelector('.ch_name')?.textContent || ('卡' + (i + 1));
                add('卡片' + (i + 1) + '坐标', name + ' top=' + Math.round(c.r.top) + ' left=' + Math.round(c.r.left) + ' ' + Math.round(c.r.width) + '×' + Math.round(c.r.height), false);
            }
        }
    }

    const decorated = document.querySelectorAll('#rm_print_characters_block .character_select.card-feed-item').length;
    add('已美化卡片', decorated + ' 张', decorated === 0);

    return { lines, problem };
}

/* ------------------------------------------------------------------ *
 * 扩展程序面板：把插件名和“诊断”按钮注入到「扩展程序」设置面板
 * （和酒馆助手等第三方扩展一样，显示在扩展程序设置里）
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
    let result;
    try {
        result = runDiagnostics();
    } catch (e) {
        box.innerHTML = '<div class="ccg-diag-error">诊断失败：' + escapeHtml(String((e && e.message) || e)) + '</div>';
        return;
    }
    const title = result.problem ? '⚠️ 发现异常，请对照下面项目检查' : '✅ 一切正常';
    const items = result.lines.map(l => '<div class="ccg-diag-line">' + escapeHtml(l) + '</div>').join('');
    box.innerHTML =
        '<div class="ccg-diag-head ' + (result.problem ? 'ccg-diag-bad' : 'ccg-diag-ok') + '">' + title + '</div>' +
        '<div class="ccg-diag-time">' + new Date().toLocaleTimeString() + ' · v' + VERSION + '</div>' +
        items;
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

    // 4) 立即美化一次角色卡（隐藏版本号、加大卡片、加编辑按钮）
    safe('卡片美化', decorateCards);

    // 5) 角色列表每次重绘后自动重新美化，并刷新面板诊断
    safe('重绘监听', () => {
        eventSource.on(event_types.CHARACTER_PAGE_LOADED, () => {
            disableNativeGrid();
            decorateCards();
            refreshDiagnosticReport();
        });
    });

    // 6) 兜底：列表 DOM 变化时重新美化
    safe('DOM监听', () => {
        const block = document.querySelector('#rm_print_characters_block');
        if (block) {
            let timer = null;
            const observer = new MutationObserver(() => {
                clearTimeout(timer);
                timer = setTimeout(() => decorateCards(), 80);
            });
            observer.observe(block, { childList: true });
        }
    });

    // 7) 每页数量：延后执行，避免启动时与其它扩展的初始化冲突
    safe('每页数量', () => {
        if (ensureLargePageSize()) {
            setTimeout(() => {
                printCharacters(true).catch(e => console.warn('[character-card-gallery] 重绘失败', e));
            }, 300);
        }
    });

    // 8) 把“角色卡画廊 + 诊断按钮”注入到扩展程序设置面板
    safe('扩展程序面板', () => {
        let tries = 0;
        const tryInject = () => {
            if (injectSettingsPanel()) return;
            if (++tries < 40) setTimeout(tryInject, 400);
        };
        tryInject();
    });

    // 9) 启动错误只写入控制台；如需查看，可在扩展程序面板点“运行诊断”
    if (errors.length) {
        console.error('[character-card-gallery] 启动出错', errors);
    }
});

const STORAGE_KEY = 'netizen_posts_v4';
const REPORT_KEY = 'netizen_reports_v3';
const MAX_STORAGE_WARN_BYTES = 4 * 1024 * 1024; // ~4 MB peringatan kuota localStorage

const initialPosts = [
    {
        id: 1,
        author: "Marwah A.",
        category: "Edukasi Digital",
        content: "Sebelum meneruskan berita di grup percakapan, selalu cek dulu 3 hal: sumber tepercaya, tanggal kejadian, dan judul tidak provokatif. #SaringSebelumSharing #InternetSehat",
        image: "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=600&q=80",
        likes: 24,
        likedByMe: false,
        isSaved: true,
        ethicsStatus: "Positif",
        time: "10 menit yang lalu",
        comments: [
            {
                id: 101,
                author: "Rizal",
                text: "Setuju banget! Budaya saring sebelum sharing harus terus ditingkatkan.",
                replies: [
                    { id: 201, author: "Marwah A.", text: "Makasih dukungannya, Rizal!" }
                ]
            }
        ]
    },
    {
        id: 2,
        author: "Budi Santoso",
        category: "Opini & Diskusi",
        content: "Perbedaan pendapat di media sosial itu wajar, selama tidak berubah menjadi serangan pribadi atau ujaran kebencian. #BijakBermedia #StopHoax",
        image: "",
        likes: 15,
        likedByMe: false,
        isSaved: false,
        ethicsStatus: "Positif",
        time: "1 jam yang lalu",
        comments: []
    },
    {
        id: 3,
        author: "Dewi Lestari",
        category: "Inspirasi",
        content: "Menebarkan kalimat positif membuat linimasa lebih nyaman dibaca. #InternetSehat",
        image: "https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=600&q=80",
        likes: 42,
        likedByMe: false,
        isSaved: false,
        ethicsStatus: "Positif",
        time: "3 jam yang lalu",
        comments: []
    }
];

const toxicPatterns = [/\bbodoh\b/i, /\bgoblok\b/i, /\bjelek\b/i, /\bancam\b/i, /\bpenipu\b/i, /\bbenci\b/i, /\bhoax\b/i, /\bhancurkan\b/i, /\bfitnah\b/i];
const positivePatterns = [/\bbijak\b/i, /\bedukasi\b/i, /terima kasih/i, /\bsemangat\b/i, /\bsantun\b/i, /\bmanfaat\b/i, /\bberbagi\b/i, /\bpositif\b/i];

let posts = loadPosts();
let reports = loadReports();
let activeFilter = 'all';
let reportFilter = 'all';
let searchQuery = '';
let targetReportId = null;
let uploadedImageDataUrl = '';
let searchDebounceTimer = null;

document.addEventListener("DOMContentLoaded", () => {
    if (localStorage.getItem('darkMode') === 'true') {
        document.documentElement.classList.add('dark');
        setDarkIcon(true);
    }

    const authorInput = document.getElementById('authorInput');
    if (authorInput) {
        authorInput.addEventListener('input', () => syncProfileHeader(authorInput.value));
    }

    document.getElementById('feedContainer')?.addEventListener('click', (e) => {
        const likeBtn = e.target.closest('[data-action="like"]');
        if (!likeBtn) return;
        toggleLike(likeBtn.dataset.postId);
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            closeReportModal();
            closeModerationModal();
        }
    });

    syncProfileHeader('');
    updateFilterButtons();
    updateReportFilterButtons();
    renderPosts();
    updateStats();
    refreshIcons();
});

function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
    }
}

function syncProfileHeader(nameValue) {
    const clean = (nameValue || '').trim();
    const displayNameEl = document.getElementById('userDisplayName');
    const avatarEl = document.getElementById('userAvatarBadge');
    if (displayNameEl) displayNameEl.textContent = clean || 'Warga Netizen Bijak';
    if (avatarEl) {
        if (!clean) {
            avatarEl.textContent = 'NB';
        } else {
            const parts = clean.split(/\s+/).slice(0, 2);
            avatarEl.textContent = parts.map(p => p.charAt(0).toUpperCase()).join('') || 'NB';
        }
    }
}

function loadPosts() {
    try {
        const raw = JSON.parse(localStorage.getItem(STORAGE_KEY))
            ?? JSON.parse(localStorage.getItem('netizen_posts_v3'));
        if (!Array.isArray(raw) || !raw.length) return structuredClone(initialPosts);
        return raw.map((p, idx) => ({
            ...p,
            id: Number(p.id) || (Date.now() + idx),
            likes: Math.max(0, Number(p.likes) || 0),
            likedByMe: Boolean(p.likedByMe),
            isSaved: Boolean(p.isSaved),
            comments: Array.isArray(p.comments) ? p.comments.map((c, cIdx) => ({
                ...c,
                id: Number(c.id) || (Date.now() + idx * 100 + cIdx),
                replies: Array.isArray(c.replies) ? c.replies.map((r, rIdx) => ({
                    ...r,
                    id: Number(r.id) || (Date.now() + idx * 1000 + cIdx * 10 + rIdx)
                })) : []
            })) : []
        }));
    } catch {
        return structuredClone(initialPosts);
    }
}

function loadReports() {
    try {
        const raw = JSON.parse(localStorage.getItem(REPORT_KEY))
            ?? JSON.parse(localStorage.getItem('netizen_reports_v2'));
        if (!Array.isArray(raw)) return [];
        return raw.map((r, idx) => ({
            ...r,
            id: Number(r.id) || (Date.now() + idx),
            status: r.status === 'resolved' ? 'resolved' : 'open'
        }));
    } catch {
        return [];
    }
}

function estimateStorageBytes() {
    const p = localStorage.getItem(STORAGE_KEY) || '';
    const r = localStorage.getItem(REPORT_KEY) || '';
    return new Blob([p, r]).size;
}

function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function savePosts() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(posts));
        updateStorageBadge();
        if (estimateStorageBytes() > MAX_STORAGE_WARN_BYTES) {
            showToast("Penyimpanan lokal hampir penuh. Pertimbangkan Export JSON.");
        }
    } catch {
        showToast("Gagal menyimpan: kuota localStorage penuh.");
    }
}

function saveReports() {
    try {
        localStorage.setItem(REPORT_KEY, JSON.stringify(reports));
        updateStorageBadge();
    } catch {
        showToast("Gagal menyimpan riwayat laporan.");
    }
}

function updateStorageBadge() {
    const badge = document.getElementById('storageUsageBadge');
    if (badge) badge.textContent = formatBytes(estimateStorageBytes());
}

function showToast(message) {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.remove('hidden');
    clearTimeout(window.__toastTimer);
    window.__toastTimer = setTimeout(() => toast.classList.add('hidden'), 2600);
}

function escapeHtml(str = '') {
    return String(str).replace(/[&<>"']/g, m => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
}

function sanitizeImageSrc(src = '') {
    const trimmed = src.trim();
    if (/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(trimmed)) return trimmed;
    try {
        const parsed = new URL(trimmed);
        return ['http:', 'https:'].includes(parsed.protocol) ? parsed.href : '';
    } catch {
        return '';
    }
}

function formatContentWithHashtags(escapedText) {
    return escapedText.replace(/(#[A-Za-z0-9_]+)/g, (tag) => {
        const cleanTag = tag.replace(/'/g, '');
        return `<button type="button" onclick="searchByHashtag('${cleanTag}')" class="text-teal-600 dark:text-teal-400 font-semibold hover:underline">${tag}</button>`;
    });
}

function toggleDarkMode() {
    const isDark = document.documentElement.classList.toggle('dark');
    localStorage.setItem('darkMode', isDark);
    setDarkIcon(isDark);
    refreshIcons();
}

function setDarkIcon(isDark) {
    document.getElementById('darkModeIcon')?.setAttribute('data-lucide', isDark ? 'sun' : 'moon');
}

function onContentInput(text) {
    document.getElementById('charCounter').textContent = `${text.length} / 500`;
    checkEthics(text);
}

function previewImageUrl(url) {
    uploadedImageDataUrl = '';
    const safe = sanitizeImageSrc(url);
    const box = document.getElementById('imagePreviewBox');
    const img = document.getElementById('imagePreviewImg');
    if (safe) {
        img.src = safe;
        box.classList.remove('hidden');
    } else {
        img.src = '';
        box.classList.add('hidden');
    }
}

async function compressImageFile(file, maxWidth = 900, quality = 0.78) {
    const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });

    const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = dataUrl;
    });

    const scale = Math.min(1, maxWidth / (img.width || maxWidth));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', quality);
}

async function handleImageUpload(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
        event.target.value = '';
        return showToast("Ukuran file asli maksimal 5 MB.");
    }
    try {
        uploadedImageDataUrl = await compressImageFile(file);
        document.getElementById('imageInput').value = '';
        document.getElementById('imagePreviewImg').src = uploadedImageDataUrl;
        document.getElementById('imagePreviewBox').classList.remove('hidden');
        showToast("Gambar dikompresi otomatis untuk pratinjau.");
    } catch {
        showToast("Gagal memproses gambar.");
    }
}

function clearImageDraft() {
    uploadedImageDataUrl = '';
    document.getElementById('imageInput').value = '';
    document.getElementById('imageFileInput').value = '';
    document.getElementById('imagePreviewImg').src = '';
    document.getElementById('imagePreviewBox').classList.add('hidden');
}

function analyzeEthics(text) {
    const hasToxic = toxicPatterns.some(r => r.test(text));
    const hasPositive = positivePatterns.some(r => r.test(text));
    if (hasToxic) return { status: 'Perhatian', label: 'Perlu Ditinjau', msg: 'Terdeteksi kata yang berpotensi kurang santun/provokatif.' };
    if (hasPositive) return { status: 'Positif', label: 'Etis & Positif', msg: 'Kalimat bernuansa positif dan santun.' };
    return { status: 'Netral', label: 'Netral', msg: 'Teks memenuhi standar etika dasar.' };
}

function checkEthics(text) {
    const statusDiv = document.getElementById('ethicsStatus');
    if (!text.trim()) return statusDiv.classList.add('hidden');

    const res = analyzeEthics(text);
    statusDiv.classList.remove('hidden');
    document.getElementById('ethicsText').textContent = res.msg;
    document.getElementById('ethicsScoreBadge').textContent = res.label;

    const icon = document.getElementById('ethicsIcon');
    if (res.status === 'Perhatian') {
        statusDiv.className = "p-3 rounded-xl text-xs flex items-center justify-between bg-rose-50 text-rose-800 border border-rose-200";
        icon.setAttribute('data-lucide', 'alert-circle');
    } else if (res.status === 'Positif') {
        statusDiv.className = "p-3 rounded-xl text-xs flex items-center justify-between bg-emerald-50 text-emerald-800 border border-emerald-200";
        icon.setAttribute('data-lucide', 'check-circle-2');
    } else {
        statusDiv.className = "p-3 rounded-xl text-xs flex items-center justify-between bg-slate-100 text-slate-700 border border-slate-200";
        icon.setAttribute('data-lucide', 'info');
    }
    refreshIcons();
}

function submitPost() {
    const author = document.getElementById('authorInput').value.trim() || 'Netizen Anonim';
    const category = document.getElementById('categorySelect').value;
    const content = document.getElementById('postContent').value.trim();
    const thinkChecked = document.getElementById('thinkConfirmCheck')?.checked;
    const image = uploadedImageDataUrl || sanitizeImageSrc(document.getElementById('imageInput').value);

    if (!content) return showToast("Mohon isi konten postingan terlebih dahulu.");
    if (!thinkChecked) return showToast("Centang verifikasi THINK sebelum mempublikasikan.");

    const analysis = analyzeEthics(content);
    if (analysis.status === 'Perhatian' && !confirm("Sistem mendeteksi kata kurang santun. Tetap publikasikan?")) {
        return;
    }

    posts.unshift({
        id: Date.now(),
        author,
        category,
        content,
        image,
        likes: 0,
        likedByMe: false,
        isSaved: false,
        ethicsStatus: analysis.status,
        time: "Baru saja",
        comments: []
    });

    savePosts();
    renderPosts();
    updateStats();

    document.getElementById('postContent').value = '';
    document.getElementById('charCounter').textContent = '0 / 500';
    if (document.getElementById('thinkConfirmCheck')) {
        document.getElementById('thinkConfirmCheck').checked = false;
    }
    document.getElementById('ethicsStatus').classList.add('hidden');
    clearImageDraft();
    showToast("Konten berhasil dipublikasikan.");
}

function toggleLike(id) {
    const numId = Number(id);
    const post = posts.find(p => Number(p.id) === numId);
    if (!post) return showToast("Postingan tidak ditemukan.");

    post.likedByMe = !post.likedByMe;
    post.likes = Math.max(0, (Number(post.likes) || 0) + (post.likedByMe ? 1 : -1));
    savePosts();
    renderPosts();
}

function editPost(id) {
    const post = posts.find(p => Number(p.id) === Number(id));
    if (!post) return;
    const updated = prompt("Edit konten postingan:", post.content);
    if (updated === null) return;
    const trimmed = updated.trim();
    if (!trimmed) return showToast("Konten tidak boleh kosong.");
    post.content = trimmed;
    post.ethicsStatus = analyzeEthics(trimmed).status;
    post.time = "Diedit";
    savePosts();
    renderPosts();
    updateStats();
    showToast("Postingan diperbarui.");
}

function deletePost(id) {
    if (!confirm("Hapus postingan ini?")) return;
    posts = posts.filter(p => Number(p.id) !== Number(id));
    savePosts();
    renderPosts();
    updateStats();
    showToast("Postingan dihapus.");
}

function toggleSavePost(id) {
    const post = posts.find(p => Number(p.id) === Number(id));
    if (!post) return;
    post.isSaved = !post.isSaved;
    savePosts();
    renderPosts();
    showToast(post.isSaved ? "Disimpan ke koleksi." : "Dihapus dari simpanan.");
}

function sharePost(id) {
    const post = posts.find(p => Number(p.id) === Number(id));
    if (!post) return;
    navigator.clipboard?.writeText(post.content)
        .then(() => showToast("Teks postingan disalin ke clipboard."))
        .catch(() => showToast("Gagal menyalin teks."));
}

function openReportModal(id) {
    targetReportId = Number(id);
    document.getElementById('reportModal').classList.remove('hidden');
}

function closeReportModal() {
    targetReportId = null;
    document.getElementById('reportModal').classList.add('hidden');
}

function submitReport() {
    const reason = document.querySelector('input[name="reportReason"]:checked').value;
    const post = posts.find(p => Number(p.id) === Number(targetReportId));
    reports.unshift({
        id: Date.now(),
        postId: targetReportId,
        author: post?.author || 'Tidak diketahui',
        snippet: (post?.content || '').slice(0, 90),
        reason,
        status: 'open',
        at: new Date().toLocaleString('id-ID')
    });
    saveReports();
    updateStats();
    closeReportModal();
    showToast(`Laporan terkirim (${reason}).`);
}

function setReportFilter(mode) {
    reportFilter = mode;
    updateReportFilterButtons();
    renderModerationList();
}

function updateReportFilterButtons() {
    document.querySelectorAll('.report-filter-btn').forEach(btn => {
        const active = btn.dataset.reportFilter === reportFilter;
        btn.className = `report-filter-btn px-2.5 py-1 rounded-lg font-medium ${
            active
                ? 'bg-teal-50 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300'
                : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700'
        }`;
    });
}

function toggleReportStatus(reportId) {
    const rep = reports.find(r => Number(r.id) === Number(reportId));
    if (!rep) return;
    rep.status = rep.status === 'resolved' ? 'open' : 'resolved';
    saveReports();
    updateStats();
    renderModerationList();
}

function renderModerationList() {
    const listEl = document.getElementById('moderationList');
    if (!listEl) return;

    const filtered = reports.filter(r => {
        if (reportFilter === 'open') return r.status !== 'resolved';
        if (reportFilter === 'resolved') return r.status === 'resolved';
        return true;
    });

    if (!filtered.length) {
        listEl.innerHTML = `<p class="text-slate-400 text-center py-6">Tidak ada laporan pada filter ini.</p>`;
        return;
    }

    listEl.innerHTML = filtered.map(r => {
        const isResolved = r.status === 'resolved';
        return `
            <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
                <div class="flex items-center justify-between gap-2">
                    <span class="font-semibold ${isResolved ? 'text-emerald-600' : 'text-rose-600'}">${escapeHtml(r.reason)}</span>
                    <span class="text-[10px] text-slate-400">${escapeHtml(r.at)}</span>
                </div>
                <p class="text-slate-600 dark:text-slate-300">Penulis: <b>${escapeHtml(r.author)}</b> — "${escapeHtml(r.snippet)}"</p>
                <div class="flex items-center justify-between pt-1">
                    <span class="text-[10px] px-2 py-0.5 rounded-full ${isResolved ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">
                        ${isResolved ? 'Selesai Ditinjau' : 'Perlu Tindakan'}
                    </span>
                    <button type="button" onclick="toggleReportStatus(${r.id})" class="text-[11px] font-medium text-teal-600 hover:underline">
                        ${isResolved ? 'Buka Kembali' : 'Tandai Selesai'}
                    </button>
                </div>
            </div>
        `;
    }).join('');
}

function openModerationModal() {
    updateReportFilterButtons();
    renderModerationList();
    document.getElementById('moderationModal').classList.remove('hidden');
    refreshIcons();
}

function closeModerationModal() {
    document.getElementById('moderationModal').classList.add('hidden');
}

function clearReports() {
    if (!confirm("Hapus semua riwayat laporan?")) return;
    reports = [];
    saveReports();
    updateStats();
    renderModerationList();
}

function addComment(postId) {
    const input = document.getElementById(`commentInput-${postId}`);
    const text = input.value.trim();
    if (!text) return;
    const post = posts.find(p => Number(p.id) === Number(postId));
    if (!post) return;
    post.comments.push({ id: Date.now(), author: "Anda", text, replies: [] });
    savePosts();
    renderPosts();
}

function editComment(postId, commentId) {
    const post = posts.find(p => Number(p.id) === Number(postId));
    const comment = post?.comments.find(c => Number(c.id) === Number(commentId));
    if (!comment) return;
    const updated = prompt("Edit komentar:", comment.text);
    if (updated === null || !updated.trim()) return;
    comment.text = updated.trim();
    savePosts();
    renderPosts();
}

function addReply(postId, commentId) {
    const input = document.getElementById(`replyInput-${postId}-${commentId}`);
    const text = input.value.trim();
    if (!text) return;
    const post = posts.find(p => Number(p.id) === Number(postId));
    const comment = post?.comments.find(c => Number(c.id) === Number(commentId));
    if (!comment) return;
    comment.replies = comment.replies || [];
    comment.replies.push({ id: Date.now(), author: "Anda", text });
    savePosts();
    renderPosts();
}

function editReply(postId, commentId, replyId) {
    const post = posts.find(p => Number(p.id) === Number(postId));
    const comment = post?.comments.find(c => Number(c.id) === Number(commentId));
    const reply = comment?.replies?.find(r => Number(r.id) === Number(replyId));
    if (!reply) return;
    const updated = prompt("Edit balasan:", reply.text);
    if (updated === null || !updated.trim()) return;
    reply.text = updated.trim();
    savePosts();
    renderPosts();
}

function deleteComment(postId, commentId) {
    const post = posts.find(p => Number(p.id) === Number(postId));
    if (!post) return;
    post.comments = post.comments.filter(c => Number(c.id) !== Number(commentId));
    savePosts();
    renderPosts();
}

function deleteReply(postId, commentId, replyId) {
    const post = posts.find(p => Number(p.id) === Number(postId));
    const comment = post?.comments.find(c => Number(c.id) === Number(commentId));
    if (!comment) return;
    comment.replies = (comment.replies || []).filter(r => Number(r.id) !== Number(replyId));
    savePosts();
    renderPosts();
}

function filterFeed(filter) {
    activeFilter = filter;
    updateFilterButtons();
    renderPosts();
}

function updateFilterButtons() {
    document.querySelectorAll('.filter-btn').forEach(btn => {
        const active = btn.dataset.filter === activeFilter;
        btn.className = `filter-btn px-3 py-1 rounded-lg font-medium flex items-center gap-1 ${
            active
                ? 'text-teal-700 bg-teal-50 dark:bg-teal-900/40 dark:text-teal-300'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-700'
        }`;
    });
}

function handleSearch() {
    const input = document.getElementById('searchInput');
    const clearBtn = document.getElementById('clearSearchBtn');
    const val = input.value.trim();
    if (clearBtn) clearBtn.classList.toggle('hidden', !val);

    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(() => {
        searchQuery = val.toLowerCase();
        renderPosts();
    }, 180);
}

function clearSearch() {
    const input = document.getElementById('searchInput');
    if (input) input.value = '';
    searchQuery = '';
    document.getElementById('clearSearchBtn')?.classList.add('hidden');
    renderPosts();
}

function searchByHashtag(tag) {
    searchQuery = tag.toLowerCase();
    const input = document.getElementById('searchInput');
    if (input) input.value = tag;
    document.getElementById('clearSearchBtn')?.classList.remove('hidden');
    renderPosts();
}

function exportPostsJson() {
    const payload = JSON.stringify({ version: 4, exportedAt: new Date().toISOString(), posts, reports }, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'netizenbijak-backup.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast("Backup JSON berhasil diunduh.");
}

function importPostsJson(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
        try {
            const parsed = JSON.parse(String(reader.result || '{}'));
            if (!Array.isArray(parsed.posts)) return showToast("Format JSON tidak valid: field posts wajib array.");
            const validPosts = parsed.posts.filter(p => p && typeof p.content === 'string');
            if (!validPosts.length) return showToast("Tidak ada postingan valid di file JSON.");
            posts = validPosts;
            reports = Array.isArray(parsed.reports) ? parsed.reports : [];
            savePosts();
            saveReports();
            renderPosts();
            updateStats();
            showToast("Data berhasil diimpor.");
        } catch {
            showToast("Gagal membaca file JSON.");
        }
    };
    reader.readAsText(file);
    event.target.value = '';
}

function updateStats() {
    const total = posts.length;
    const warnings = posts.filter(p => p.ethicsStatus === 'Perhatian').length;
    const openReports = reports.filter(r => r.status !== 'resolved').length;
    const score = total ? Math.max(0, Math.round(((total - warnings) / total) * 100)) : 100;

    document.getElementById('statPostsCount').textContent = total;
    document.getElementById('statScore').textContent = `${score}%`;
    document.getElementById('statReportsCount').textContent = openReports;
    document.getElementById('navReportCount').textContent = openReports;
    document.getElementById('userStatusBadge').textContent =
        score >= 90 ? "Status: Kontributor Etis" : "Status: Perlu Evaluasi Etika";
    updateStorageBadge();
}

function resetDemoData() {
    if (!confirm("Kembalikan postingan dan laporan ke data awal?")) return;
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(REPORT_KEY);
    posts = structuredClone(initialPosts);
    reports = [];
    renderPosts();
    updateStats();
    showToast("Data demo dikembalikan.");
}

function renderPosts() {
    const container = document.getElementById('feedContainer');
    const sortBy = document.getElementById('sortSelect').value;

    const list = posts
        .filter(p => {
            const matchCat = activeFilter === 'all' ? true : activeFilter === 'saved' ? p.isSaved : p.category === activeFilter;
            const matchSearch = !searchQuery || p.content.toLowerCase().includes(searchQuery) || p.author.toLowerCase().includes(searchQuery);
            return matchCat && matchSearch;
        })
        .sort((a, b) => sortBy === 'popular' ? b.likes - a.likes : b.id - a.id);

    if (!list.length) {
        container.innerHTML = `
            <div class="bg-white dark:bg-slate-800 p-8 rounded-2xl text-center border border-slate-200 dark:border-slate-700 space-y-3">
                <i data-lucide="inbox" class="w-10 h-10 text-slate-300 mx-auto"></i>
                <p class="text-xs text-slate-500">Tidak ada konten yang cocok.</p>
                ${(searchQuery || activeFilter !== 'all') ? `
                    <button type="button" onclick="clearSearch(); filterFeed('all');" class="px-3 py-1.5 rounded-xl bg-teal-600 text-white text-xs font-medium">
                        Tampilkan Semua Konten
                    </button>
                ` : ''}
            </div>`;
        refreshIcons();
        return;
    }

    container.innerHTML = list.map(post => {
        const isToxic = post.ethicsStatus === "Perhatian";
        const safeImg = sanitizeImageSrc(post.image);
        const commentsHtml = (post.comments || []).map(c => {
            const repliesHtml = (c.replies || []).map(r => `
                <div class="flex items-start justify-between gap-2 pl-4 ml-2 border-l border-teal-500/40 text-[11px] text-slate-600 dark:text-slate-300">
                    <div><b>${escapeHtml(r.author)}:</b> ${escapeHtml(r.text)}</div>
                    <div class="flex gap-1.5 shrink-0">
                        <button type="button" onclick="editReply(${post.id}, ${c.id}, ${r.id})" class="text-slate-400 hover:text-teal-600" title="Edit balasan">edit</button>
                        <button type="button" onclick="deleteReply(${post.id}, ${c.id}, ${r.id})" class="text-slate-400 hover:text-rose-500" title="Hapus balasan">&times;</button>
                    </div>
                </div>
            `).join('');

            return `
                <div class="bg-slate-50 dark:bg-slate-900/60 px-3 py-2 rounded-xl text-xs space-y-1.5">
                    <div class="flex items-start justify-between gap-2">
                        <div>
                            <span class="font-semibold text-slate-700 dark:text-slate-200">${escapeHtml(c.author)}:</span>
                            <span class="text-slate-600 dark:text-slate-300">${escapeHtml(c.text)}</span>
                        </div>
                        <div class="flex gap-1.5 shrink-0">
                            <button type="button" onclick="editComment(${post.id}, ${c.id})" class="text-slate-400 hover:text-teal-600" title="Edit komentar">edit</button>
                            <button type="button" onclick="deleteComment(${post.id}, ${c.id})" class="text-slate-400 hover:text-rose-500" title="Hapus komentar">&times;</button>
                        </div>
                    </div>
                    ${repliesHtml}
                    <div class="flex gap-1.5 pt-1">
                        <input id="replyInput-${post.id}-${c.id}" type="text" placeholder="Balas komentar..." onkeydown="if(event.key==='Enter') addReply(${post.id}, ${c.id})" class="flex-1 text-[11px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none">
                        <button type="button" onclick="addReply(${post.id}, ${c.id})" class="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-[11px] font-medium">Balas</button>
                    </div>
                </div>
            `;
        }).join('');

        return `
            <article class="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm space-y-3">
                <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-3">
                        <div class="w-8 h-8 rounded-full bg-teal-100 dark:bg-teal-900/50 text-teal-700 dark:text-teal-300 flex items-center justify-center font-bold text-xs">
                            ${escapeHtml(post.author.charAt(0).toUpperCase())}
                        </div>
                        <div>
                            <h4 class="font-bold text-slate-800 dark:text-white text-xs">${escapeHtml(post.author)}</h4>
                            <span class="text-[10px] text-slate-400">${escapeHtml(post.time)} • ${escapeHtml(post.category)}</span>
                        </div>
                    </div>
                    <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full ${isToxic ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'}">
                        ${escapeHtml(post.ethicsStatus)}
                    </span>
                </div>

                <p class="text-xs leading-relaxed whitespace-pre-line">${formatContentWithHashtags(escapeHtml(post.content))}</p>

                ${safeImg ? `
                    <div class="post-image-container">
                        <img src="${safeImg}" alt="Lampiran konten" loading="lazy" onerror="this.parentElement.remove()">
                    </div>
                ` : ''}

                <div class="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-700 text-xs">
                    <div class="flex items-center gap-3">
                        <button type="button" data-action="like" data-post-id="${post.id}" class="flex items-center gap-1 ${post.likedByMe ? 'text-rose-600 font-semibold' : 'text-slate-500 hover:text-rose-600'}">
                            <i data-lucide="heart" class="w-4 h-4"></i> ${post.likes}
                        </button>
                        <button type="button" onclick="toggleSavePost(${post.id})" class="flex items-center gap-1 ${post.isSaved ? 'text-teal-600 font-semibold' : 'text-slate-500 hover:text-teal-600'}">
                            <i data-lucide="bookmark" class="w-4 h-4"></i> ${post.isSaved ? 'Tersimpan' : 'Simpan'}
                        </button>
                        <button type="button" onclick="sharePost(${post.id})" class="flex items-center gap-1 text-slate-500 hover:text-slate-800 dark:hover:text-white">
                            <i data-lucide="copy" class="w-4 h-4"></i> Salin
                        </button>
                    </div>
                    <div class="flex items-center gap-2">
                        <button type="button" onclick="editPost(${post.id})" class="text-slate-400 hover:text-teal-600" title="Edit"><i data-lucide="pencil" class="w-3.5 h-3.5"></i></button>
                        <button type="button" onclick="openReportModal(${post.id})" class="text-slate-400 hover:text-amber-600" title="Laporkan"><i data-lucide="flag" class="w-3.5 h-3.5"></i></button>
                        <button type="button" onclick="deletePost(${post.id})" class="text-slate-400 hover:text-rose-600" title="Hapus"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
                    </div>
                </div>

                <div class="space-y-2 pt-2">
                    ${commentsHtml}
                    <div class="flex gap-2">
                        <input id="commentInput-${post.id}" type="text" placeholder="Tulis komentar santun..." onkeydown="if(event.key==='Enter') addComment(${post.id})" class="flex-1 text-xs px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:outline-none">
                        <button type="button" onclick="addComment(${post.id})" class="px-3 py-1.5 rounded-xl bg-slate-800 dark:bg-teal-600 text-white text-xs font-medium">Kirim</button>
                    </div>
                </div>
            </article>
        `;
    }).join('');

    refreshIcons();
}

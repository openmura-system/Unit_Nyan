// ==========================================
// 単位にゃん - JavaScriptファイル
// 1画面構成：科目カード上で欠席の記録まで完結する
// データは localStorage の 'subjects' に保存（従来と互換）
// ==========================================

let subjects = loadSubjects();

// 学期設定
const SEMESTER_WEEKS = {
    first: 15,  // 前期
    second: 18  // 後期
};

function loadSubjects() {
    try {
        const parsed = JSON.parse(localStorage.getItem('subjects') || '[]');
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function saveSubjects() {
    localStorage.setItem('subjects', JSON.stringify(subjects));
}

// ==========================================
// 初期化処理
// ==========================================
document.addEventListener('DOMContentLoaded', function() {
    render();
    document.getElementById('subjectForm').addEventListener('submit', addSubject);
    document.getElementById('exportBtn').addEventListener('click', exportData);
    document.getElementById('importFile').addEventListener('change', importData);
});

// ==========================================
// 科目管理
// ==========================================
function createSubject(name, weeklyClasses, required) {
    return {
        id: Date.now().toString(),
        name,
        required,
        weeklyClasses,
        absentCount: 0,
        maxAbsent: weeklyClasses * 7 - 1,
        totalClasses: weeklyClasses * (SEMESTER_WEEKS.first + SEMESTER_WEEKS.second)
    };
}

function addSubject(event) {
    event.preventDefault();

    const name = document.getElementById('subjectName').value;
    const weeklyClasses = parseInt(document.getElementById('weeklyClasses').value);
    const required = document.getElementById('required').value === 'true';

    subjects.push(createSubject(name, weeklyClasses, required));
    saveSubjects();
    document.getElementById('subjectForm').reset();
    render();
    alert('科目を追加しました！');
}

function deleteSubject(subjectId) {
    if (confirm('本当にこの科目を削除しますか？')) {
        subjects = subjects.filter(s => s.id !== subjectId);
        saveSubjects();
        render();
    }
}

// ==========================================
// 出席管理
// ==========================================
function addAbsence(subjectId) {
    const subject = subjects.find(s => s.id === subjectId);
    if (subject && subject.absentCount < subject.maxAbsent) {
        subject.absentCount++;
        saveSubjects();
        render();
    }
}

function removeAbsence(subjectId) {
    const subject = subjects.find(s => s.id === subjectId);
    if (subject && subject.absentCount > 0) {
        subject.absentCount--;
        saveSubjects();
        render();
    }
}

// ==========================================
// データの書き出し / 読み込み（端末間の持ち運び）
// ==========================================
function exportData() {
    const data = JSON.stringify({ app: 'unit-nyan', version: 1, subjects }, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'unit-nyan-backup.json';
    a.click();
    URL.revokeObjectURL(url);
}

// 書き出したJSONとして妥当かチェックする（科目配列そのものでも受け付ける）
function parseImport(text) {
    const parsed = JSON.parse(text);
    const list = Array.isArray(parsed) ? parsed : parsed.subjects;
    if (!Array.isArray(list)) throw new Error('subjects not found');
    return list.filter(s =>
        s && typeof s.name === 'string' &&
        Number.isFinite(Number(s.weeklyClasses)) &&
        Number.isFinite(Number(s.absentCount))
    ).map(s => {
        const weeklyClasses = Number(s.weeklyClasses);
        return {
            id: String(s.id ?? Date.now() + Math.random()),
            name: s.name,
            required: s.required === true,
            weeklyClasses,
            absentCount: Math.max(0, Number(s.absentCount)),
            maxAbsent: Number.isFinite(Number(s.maxAbsent)) ? Number(s.maxAbsent) : weeklyClasses * 7 - 1,
            totalClasses: Number.isFinite(Number(s.totalClasses))
                ? Number(s.totalClasses)
                : weeklyClasses * (SEMESTER_WEEKS.first + SEMESTER_WEEKS.second)
        };
    });
}

function importData(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function() {
        try {
            const imported = parseImport(String(reader.result));
            if (!confirm(`科目 ${imported.length} 件を読み込みます。今のデータは上書きされます。よろしいですか？`)) return;
            subjects = imported;
            saveSubjects();
            render();
            alert('読み込みました！');
        } catch {
            alert('読み込めませんでした。単位にゃんの書き出しファイルを選んでください。');
        }
        event.target.value = '';
    };
    reader.readAsText(file);
}

// ==========================================
// 計算
// ==========================================
function calculateRiskLevel(subject) {
    const remaining = subject.maxAbsent - subject.absentCount;

    if (subject.absentCount >= subject.maxAbsent) {
        return { level: '🔴 留年確定', class: 'risk-critical' };
    } else if (remaining <= 1) {
        return { level: '🔴 超危険', class: 'risk-danger' };
    } else if (remaining <= 2) {
        return { level: '🟡 危険', class: 'risk-warning' };
    } else {
        return { level: '🟢 安全', class: 'risk-safe' };
    }
}

function calculateAttendanceRate(subject) {
    if (subject.totalClasses === 0) return 100;
    const attendedClasses = subject.totalClasses - subject.absentCount;
    return Math.max(0, (attendedClasses / subject.totalClasses) * 100);
}

function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
}

// ==========================================
// 表示
// ==========================================
function render() {
    renderOverview();
    renderSubjects();
}

function renderOverview() {
    const totalSubjects = subjects.length;
    const dangerousSubjects = subjects.filter(s => {
        const risk = calculateRiskLevel(s);
        return risk.class === 'risk-danger' || risk.class === 'risk-critical';
    }).length;
    const avgAttendance = totalSubjects > 0
        ? subjects.reduce((sum, s) => sum + calculateAttendanceRate(s), 0) / totalSubjects
        : 100;

    document.getElementById('overview').innerHTML = `
        <div class="overview-card">
            <div class="overview-value">${totalSubjects}</div>
            <div class="overview-label">履修科目数</div>
        </div>
        <div class="overview-card">
            <div class="overview-value">${dangerousSubjects}</div>
            <div class="overview-label">危険な科目</div>
        </div>
        <div class="overview-card">
            <div class="overview-value">${avgAttendance.toFixed(1)}%</div>
            <div class="overview-label">平均出席率</div>
        </div>
    `;
}

function renderSubjects() {
    const container = document.getElementById('subjectsList');

    if (subjects.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <div style="font-size: 3em; margin-bottom: 20px;">📚</div>
                <h3>科目が登録されていません</h3>
                <p>下の「科目を追加」から科目を追加してください</p>
            </div>
        `;
        return;
    }

    container.innerHTML = subjects.map(subject => {
        const risk = calculateRiskLevel(subject);
        const attendanceRate = calculateAttendanceRate(subject);
        const remaining = subject.maxAbsent - subject.absentCount;

        return `
            <div class="subject-card">
                <div class="subject-header">
                    <div class="subject-name">${escapeHtml(subject.name)}</div>
                    <div class="risk-badge ${risk.class}">${risk.level}</div>
                </div>
                <div class="subject-stats">
                    <div class="stat-item">
                        <div class="stat-value">${subject.absentCount}</div>
                        <div class="stat-label">欠席回数</div>
                    </div>
                    <div class="stat-item">
                        <div class="stat-value">${remaining}</div>
                        <div class="stat-label">残り休める回数</div>
                    </div>
                    <div class="stat-item">
                        <div class="stat-value">${attendanceRate.toFixed(1)}%</div>
                        <div class="stat-label">出席率</div>
                    </div>
                </div>
                <div class="progress-bar">
                    <div class="progress-fill ${risk.class === 'risk-safe' ? 'progress-safe' : risk.class === 'risk-warning' ? 'progress-warning' : 'progress-danger'}"
                         style="width: ${attendanceRate}%"></div>
                </div>
                <div class="card-actions">
                    <span class="subject-meta">週${subject.weeklyClasses}回 • ${subject.required ? '必修' : '選択'} • 欠席 ${subject.absentCount}/${subject.maxAbsent}</span>
                    <span>
                        <button class="btn btn-danger" onclick="addAbsence('${subject.id}')"
                                ${subject.absentCount >= subject.maxAbsent ? 'disabled' : ''}>欠席 +1</button>
                        <button class="btn btn-warning" onclick="removeAbsence('${subject.id}')"
                                ${subject.absentCount === 0 ? 'disabled' : ''}>取消 -1</button>
                        <button class="btn btn-subtle" onclick="deleteSubject('${subject.id}')">削除</button>
                    </span>
                </div>
            </div>
        `;
    }).join('');
}

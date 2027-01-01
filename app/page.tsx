'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

interface LeadLog {
  id: string;
  created_at: string;
  action_type: 'CALL' | 'ZALO' | 'FORM_WEB' | 'FORM_SOP' | 'PAGE_VIEW';
  target_value: string;
  page_url: string;
  button_label: string;
  device_type: 'Mobile' | 'Desktop';
  os_browser: string;
  referrer: string;
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  gclid: string;
  is_google_ads: boolean;
  time_on_page: number;
  status: 'HOP_LE' | 'NGHI_NGO_BOT';
  ip_address?: string;
  form_data?: Record<string, string>;
}

type FilterKey = 'ALL' | 'ZALO' | 'CALL' | 'FORM_WEB' | 'FORM_SOP' | 'PAGE_VIEW' | 'GOOGLE_ADS' | 'BOT';
type DateRange = 'today' | 'yesterday' | '7days' | 'all';

function formatVnTime(iso: string) {
  const d = new Date(iso);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour12: false,
  }).formatToParts(d);

  const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';
  return `${get('hour')}:${get('minute')}:${get('second')} ${get('day')}-${get('month')}-${get('year')}`;
}

export default function AdminDashboard() {
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');

  const [leads, setLeads] = useState<LeadLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [range, setRange] = useState<DateRange>('today');
  const [activeFilter, setActiveFilter] = useState<FilterKey>('ALL');
  const [search, setSearch] = useState('');

  const fetchLeads = useCallback(async (selectedRange: DateRange) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/leads?range=${selectedRange}`);
      if (res.status === 401) {
        setAuthenticated(false);
        return;
      }
      const data = await res.json();
      setLeads(data.leads || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetch('/api/auth')
      .then((r) => r.json())
      .then((data) => {
        setAuthenticated(Boolean(data.authenticated));
        setAuthChecked(true);
      })
      .catch(() => setAuthChecked(true));
  }, []);

  useEffect(() => {
    if (authenticated) {
      fetchLeads(range);
    }
  }, [authenticated, range, fetchLeads]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const res = await fetch('/api/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    if (res.ok) {
      setAuthenticated(true);
      setPassword('');
    } else {
      setAuthError('Sai mật khẩu. Vui lòng thử lại.');
    }
  };

  const stats = useMemo(() => {
    const leadOnly = leads.filter((l) => l.action_type !== 'PAGE_VIEW');
    const validLeads = leadOnly.filter((l) => l.status === 'HOP_LE');
    const zaloValid = validLeads.filter((l) => l.action_type === 'ZALO').length;
    const callValid = validLeads.filter((l) => l.action_type === 'CALL').length;
    const totalZC = zaloValid + callValid;
    const zaloPct = totalZC ? Math.round((zaloValid / totalZC) * 100) : 0;
    const callPct = totalZC ? 100 - zaloPct : 0;

    const ipCounts: Record<string, number> = {};
    for (const l of leads) {
      if (l.ip_address) {
        ipCounts[l.ip_address] = (ipCounts[l.ip_address] || 0) + 1;
      }
    }

    return {
      totalValid: validLeads.length,
      zaloCallRatio: totalZC ? `${zaloPct}% / ${callPct}%` : '0% / 0%',
      googleAds: leadOnly.filter((l) => l.is_google_ads).length,
      botCount: leadOnly.filter((l) => l.status === 'NGHI_NGO_BOT').length,
      ipCounts,
      counts: {
        ALL: leadOnly.length,
        ZALO: leads.filter((l) => l.action_type === 'ZALO').length,
        CALL: leads.filter((l) => l.action_type === 'CALL').length,
        FORM_WEB: leads.filter((l) => l.action_type === 'FORM_WEB').length,
        FORM_SOP: leads.filter((l) => l.action_type === 'FORM_SOP').length,
        PAGE_VIEW: leads.filter((l) => l.action_type === 'PAGE_VIEW').length,
        GOOGLE_ADS: leads.filter((l) => l.is_google_ads).length,
        BOT: leads.filter((l) => l.status === 'NGHI_NGO_BOT').length,
      },
    };
  }, [leads]);

  const filteredLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((item) => {
      if (activeFilter === 'ALL' && item.action_type === 'PAGE_VIEW') return false;
      if (activeFilter === 'ZALO' && item.action_type !== 'ZALO') return false;
      if (activeFilter === 'CALL' && item.action_type !== 'CALL') return false;
      if (activeFilter === 'FORM_WEB' && item.action_type !== 'FORM_WEB') return false;
      if (activeFilter === 'FORM_SOP' && item.action_type !== 'FORM_SOP') return false;
      if (activeFilter === 'PAGE_VIEW' && item.action_type !== 'PAGE_VIEW') return false;
      if (activeFilter === 'GOOGLE_ADS' && !item.is_google_ads) return false;
      if (activeFilter === 'BOT' && item.status !== 'NGHI_NGO_BOT') return false;

      if (q) {
        const hay = `${item.page_url} ${item.button_label} ${item.target_value} ${item.ip_address || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [leads, activeFilter, search]);

  const exportCsv = () => {
    const headers = [
      'Thoi gian',
      'Hanh dong',
      'Dich den / SDT',
      'Trang thai',
      'Dia chi IP',
      'Trang dang xem',
      'Vi tri nut',
      'Thiet bi',
      'OS / Trinh duyet',
      'Nguon / UTM / GCLID',
      'Thoi gian tren trang (giay)',
      'Chi tiet Form',
    ];

    const rows = filteredLeads.map((l) => [
      formatVnTime(l.created_at),
      l.action_type,
      l.target_value,
      l.status,
      l.ip_address || '',
      l.page_url,
      l.button_label,
      l.device_type,
      l.os_browser,
      [l.referrer, l.utm_source, l.utm_campaign, l.gclid].filter(Boolean).join(' | '),
      String(l.time_on_page),
      l.form_data ? Object.entries(l.form_data).map(([k, v]) => `${k}: ${v}`).join(' | ') : '',
    ]);

    const csvContent =
      '\uFEFF' +
      [headers, ...rows]
        .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
        .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lead-logs-${range}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!authChecked) {
    return <div className="center-screen">Đang tải...</div>;
  }

  if (!authenticated) {
    return (
      <div className="center-screen">
        <form onSubmit={handleLogin} className="lock-card">
          <h1>Khóa Truy Cập</h1>
          <p>Nhập mật khẩu quản trị để xem nhật ký Lead</p>
          <input
            type="password"
            placeholder="Mật khẩu Admin..."
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoFocus
            required
          />
          {authError && <div className="error-text">{authError}</div>}
          <button type="submit" className="btn-primary">
            Mở khóa Dashboard
          </button>
        </form>
      </div>
    );
  }

  const pills: { key: FilterKey; label: string }[] = [
    { key: 'ALL', label: `Tất cả Lead (${stats.counts.ALL})` },
    { key: 'ZALO', label: `Chỉ Zalo (${stats.counts.ZALO})` },
    { key: 'CALL', label: `Chỉ Gọi điện (${stats.counts.CALL})` },
    { key: 'FORM_WEB', label: `Form Web (${stats.counts.FORM_WEB})` },
    { key: 'FORM_SOP', label: `Form SOP (${stats.counts.FORM_SOP})` },
    { key: 'PAGE_VIEW', label: `Vào web (${stats.counts.PAGE_VIEW})` },
    { key: 'GOOGLE_ADS', label: `Google Ads (${stats.counts.GOOGLE_ADS})` },
    { key: 'BOT', label: `Nghi ngờ Bot (${stats.counts.BOT})` },
  ];

  return (
    <main className="container">
      <header className="header">
        <h1>Nhật Ký Chi Tiết Từng Lượt Bấm Zalo, Gọi Điện &amp; Form</h1>
        <div className="header-actions">
          <button type="button" className="btn-secondary" onClick={() => fetchLeads(range)} disabled={loading}>
            {loading ? 'Đang tải...' : 'Làm mới'}
          </button>
          <button type="button" className="btn-primary" onClick={exportCsv}>
            Xuất CSV
          </button>
        </div>
      </header>

      <section className="stats-grid">
        <div className="stat-card">
          <span className="stat-label">Tổng click hợp lệ</span>
          <strong className="stat-value text-green">{stats.totalValid}</strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">Tỷ lệ Zalo / Gọi</span>
          <strong className="stat-value text-blue">{stats.zaloCallRatio}</strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">Lượt từ Google Ads</span>
          <strong className="stat-value text-amber">{stats.googleAds}</strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">Nghi ngờ Bot / Click tặc</span>
          <strong className="stat-value text-red">{stats.botCount}</strong>
        </div>
      </section>

      <section className="controls">
        <div className="pills-scroll">
          {pills.map((p) => (
            <button
              key={p.key}
              type="button"
              className={`pill ${activeFilter === p.key ? 'pill-active' : ''}`}
              onClick={() => setActiveFilter(p.key)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="filter-row">
          <select
            className="date-select"
            value={range}
            onChange={(e) => setRange(e.target.value as DateRange)}
          >
            <option value="today">Hôm nay</option>
            <option value="yesterday">Hôm qua</option>
            <option value="7days">7 ngày qua</option>
            <option value="all">Tất cả thời gian</option>
          </select>

          <input
            type="search"
            className="search-input"
            placeholder="Tìm theo URL, nút bấm, SĐT hoặc IP..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </section>

      <section className="log-list">
        {filteredLeads.length === 0 ? (
          <div className="empty-state">Chưa có lượt tương tác nào khớp bộ lọc.</div>
        ) : (
          filteredLeads.map((log) => {
            const actionBadgeClass =
              log.action_type === 'CALL'
                ? 'badge-call'
                : log.action_type === 'ZALO'
                ? 'badge-zalo'
                : log.action_type === 'PAGE_VIEW'
                ? 'badge-visit'
                : 'badge-form';

            const actionText =
              log.action_type === 'CALL'
                ? `Gọi điện${log.target_value ? `: ${log.target_value}` : ''}`
                : log.action_type === 'ZALO'
                ? 'Zalo'
                : log.action_type === 'FORM_SOP'
                ? 'Form SOP'
                : log.action_type === 'PAGE_VIEW'
                ? 'Vào web'
                : 'Form Web';

            const ipCount = log.ip_address ? stats.ipCounts[log.ip_address] || 1 : 0;

            return (
              <article key={log.id} className="log-card">
                <div className="log-top">
                  <span className="log-time">{formatVnTime(log.created_at)}</span>
                  <div className="badges">
                    <span className={`badge ${actionBadgeClass}`}>{actionText}</span>
                    {log.action_type !== 'PAGE_VIEW' && (
                      <span className={`badge ${log.status === 'HOP_LE' ? 'badge-valid' : 'badge-bot'}`}>
                        {log.status === 'HOP_LE' ? 'Hợp lệ' : 'Nghi ngờ Bot'}
                      </span>
                    )}
                  </div>
                </div>

                <div className="log-body">
                  <div className="log-row">
                    <span className="label">Địa chỉ IP:</span>
                    <span className="value mono">
                      {log.ip_address || '(Không rõ)'}
                      {ipCount > 1 && <span className="ip-repeat"> • {ipCount} lần</span>}
                    </span>
                  </div>
                  <div className="log-row">
                    <span className="label">Trang đang xem:</span>
                    <span className="value mono">{log.page_url || '/'}</span>
                  </div>
                  {log.action_type !== 'PAGE_VIEW' && (
                    <div className="log-row">
                      <span className="label">Vị trí nút bấm:</span>
                      <span className="value">{log.button_label || '(Không rõ)'}</span>
                    </div>
                  )}
                  <div className="log-row">
                    <span className="label">Nguồn &amp; Thiết bị:</span>
                    <span className="value">
                      {log.device_type === 'Mobile' ? '📱' : '💻'} {log.os_browser || log.device_type}
                      {log.is_google_ads ? ' • Google Ads' : ''}
                      {log.gclid ? ` (gclid: ${log.gclid.slice(0, 14)}...)` : ''}
                      {log.utm_source ? ` • utm: ${log.utm_source}` : ''}
                      {log.referrer && log.referrer !== 'Direct' ? ` • ref: ${log.referrer}` : ''}
                    </span>
                  </div>
                  {log.action_type !== 'PAGE_VIEW' && (
                    <div className="log-row">
                      <span className="label">Thời gian trên trang:</span>
                      <span className="value">
                        <strong>{log.time_on_page} giây</strong> trước khi bấm
                      </span>
                    </div>
                  )}
                  {log.form_data && Object.keys(log.form_data).length > 0 && (
                    <div className="form-data-box">
                      {Object.entries(log.form_data).map(([k, v]) => (
                        <div key={k} className="form-data-item">
                          <span className="form-data-key">{k}:</span> <strong>{v}</strong>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </article>
            );
          })
        )}
      </section>
    </main>
  );
}

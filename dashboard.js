// ----------------------------------------------------
// AI Marketing Dashboard - Core Logic (dashboard.js)
// ----------------------------------------------------

// Global State
let rawData = [];
let parsedRows = [];
let activeTab = 'overview'; // 'overview', 'media', 'sada'

// Chart Instances
let trendChart = null;
let costShareChart = null;
let revShareChart = null;

// Table Sorting States
let mediaSortColumn = 'roas';
let mediaSortDirection = 'desc'; // 'asc' or 'desc'

// Initial Load
document.addEventListener('DOMContentLoaded', async () => {
  lucide.createIcons();
  
  // Set default dates
  // raw_data.tsv date range is 2026-01-01 to 2026-06-30
  // Period A default: Last 30 days (2026-06-01 to 2026-06-30)
  // Period B default: Previous 30 days (2026-05-02 to 2026-05-31)
  document.getElementById('date-a-start').value = '2026-06-01';
  document.getElementById('date-a-end').value = '2026-06-30';
  document.getElementById('date-b-start').value = '2026-05-02';
  document.getElementById('date-b-end').value = '2026-05-31';

  // Load saved API key
  loadApiKey();
  
  // Initialize UI Event Listeners
  initEventListeners();

  // Load and process data
  try {
    await loadData();
    updateDashboard();
  } catch (error) {
    console.error('Data load error:', error);
    alert('데이터 파일을 불러오는 데 실패했습니다. raw_data.tsv 파일이 같은 경로에 있는지 확인해 주세요.');
  }
});

// Load and Parse TSV File (UTF-16LE Encoded)
async function loadData() {
  const response = await fetch('raw_data.tsv');
  const arrayBuffer = await response.arrayBuffer();
  
  // Decode as UTF-16LE (BOM handles properly, but we skip it if needed)
  const decoder = new TextDecoder('utf-16le');
  const text = decoder.decode(arrayBuffer);
  
  const lines = text.split(/\r?\n/).filter(line => line.trim().length > 0);
  if (lines.length === 0) throw new Error('TSV file is empty');
  
  // Parse Headers
  // First column header starts with BOM, we clean it
  const headers = lines[0].replace(/^\ufeff/, '').split('\t').map(h => h.trim());
  
  parsedRows = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split('\t');
    if (cols.length < headers.length) continue;
    
    const row = {};
    headers.forEach((header, index) => {
      let val = cols[index] ? cols[index].trim() : '';
      // Parse numeric columns
      if (['노출수', '클릭수', '광고비용', 'CTR', 'CPC', '전환수', '전환값', 'CPA'].includes(header)) {
        row[header] = parseFloat(val) || 0;
      } else {
        row[header] = val;
      }
    });
    parsedRows.push(row);
  }
  
  // Map Korean headers to English keys for easy access
  rawData = parsedRows.map(row => ({
    sada: row['SA/DA'],
    media: row['매체'],
    date: row['날짜'],
    impressions: row['노출수'],
    clicks: row['클릭수'],
    cost: row['광고비용'],
    ctr: row['CTR'], // in % e.g. 0.3903%
    cpc: row['CPC'],
    conversions: row['전환수'],
    revenue: row['전환값'],
    cpa: row['CPA']
  }));
  
  console.log('Parsed rows:', rawData.length);
}

// UI Event Listeners Initialization
function initEventListeners() {
  // Navigation Tabs
  const navOverview = document.getElementById('nav-overview');
  const navMedia = document.getElementById('nav-media');
  const navSada = document.getElementById('nav-sada');
  
  const tabs = [
    { el: navOverview, name: 'overview' },
    { el: navMedia, name: 'media' },
    { el: navSada, name: 'sada' }
  ];
  
  tabs.forEach(tab => {
    tab.el.addEventListener('click', (e) => {
      e.preventDefault();
      tabs.forEach(t => t.el.classList.remove('active'));
      tab.el.classList.add('active');
      activeTab = tab.name;
      
      // Update heading title
      const pageTitle = document.getElementById('page-title');
      if (activeTab === 'overview') {
        pageTitle.innerText = '종합 대시보드';
        document.getElementById('media-table-section').style.display = 'block';
        document.getElementById('sada-table-section').style.display = 'block';
      } else if (activeTab === 'media') {
        pageTitle.innerText = '매체별 분석 리포트';
        document.getElementById('media-table-section').style.display = 'block';
        document.getElementById('sada-table-section').style.display = 'none';
      } else if (activeTab === 'sada') {
        pageTitle.innerText = 'SA/DA 퍼포먼스 분석';
        document.getElementById('media-table-section').style.display = 'none';
        document.getElementById('sada-table-section').style.display = 'block';
      }
      
      updateDashboard();
    });
  });

  // Date Change Listeners
  const dateInputs = ['date-a-start', 'date-a-end', 'date-b-start', 'date-b-end'];
  dateInputs.forEach(id => {
    document.getElementById(id).addEventListener('change', () => {
      // Validate ranges if needed, then redraw dashboard
      updateDashboard();
    });
  });

  // Comparison Toggle
  const compareToggle = document.getElementById('compare-toggle');
  compareToggle.addEventListener('change', (e) => {
    const periodBGroup = document.getElementById('period-b-group');
    const bStartInput = document.getElementById('date-b-start');
    const bEndInput = document.getElementById('date-b-end');
    
    if (e.target.checked) {
      periodBGroup.classList.remove('disabled');
      bStartInput.disabled = false;
      bEndInput.disabled = false;
      
      // Auto-calculate matching previous period if B is empty or unset
      const aStart = new Date(document.getElementById('date-a-start').value);
      const aEnd = new Date(document.getElementById('date-a-end').value);
      const diffTime = Math.abs(aEnd - aStart);
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
      
      const bEnd = new Date(aStart);
      bEnd.setDate(bEnd.getDate() - 1);
      const bStart = new Date(bEnd);
      bStart.setDate(bStart.getDate() - diffDays + 1);
      
      bStartInput.value = formatDate(bStart);
      bEndInput.value = formatDate(bEnd);
    } else {
      periodBGroup.classList.add('disabled');
      bStartInput.disabled = true;
      bEndInput.disabled = true;
    }
    updateDashboard();
  });

  // Chatbot toggle
  const btnToggleChat = document.getElementById('btn-toggle-chat-panel');
  const btnCloseChat = document.getElementById('btn-close-chat');
  const chatbotPanel = document.getElementById('chatbot-panel');
  
  btnToggleChat.addEventListener('click', () => {
    chatbotPanel.classList.toggle('closed');
  });
  
  btnCloseChat.addEventListener('click', () => {
    chatbotPanel.classList.add('closed');
  });

  // API Key Save & Clear
  document.getElementById('btn-save-key').addEventListener('click', saveApiKey);
  document.getElementById('btn-clear-key').addEventListener('click', clearApiKey);
  
  // Toggle Key Visibility
  document.getElementById('btn-toggle-key-visibility').addEventListener('click', () => {
    const input = document.getElementById('api-key-input');
    const icon = document.getElementById('icon-key-visibility');
    if (input.type === 'password') {
      input.type = 'text';
      icon.setAttribute('data-lucide', 'eye-off');
    } else {
      input.type = 'password';
      icon.setAttribute('data-lucide', 'eye');
    }
    lucide.createIcons();
  });

  // AI Comment Generation
  document.getElementById('btn-generate-ai-comments').addEventListener('click', generateAiComments);
  document.getElementById('btn-view-fallback-analysis').addEventListener('click', showFallbackAnalysis);

  // Chat Message Action
  document.getElementById('btn-send-message').addEventListener('click', handleSendMessage);
  document.getElementById('chat-input-field').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  });

  // Chat Chips suggestions
  const chips = document.querySelectorAll('.chat-suggest-chip');
  chips.forEach(chip => {
    chip.addEventListener('click', () => {
      const query = chip.getAttribute('data-query');
      document.getElementById('chat-input-field').value = query;
      handleSendMessage();
    });
  });

  // Table Sort Header Listeners
  const headers = document.querySelectorAll('#media-performance-table th[data-sort]');
  headers.forEach(h => {
    h.addEventListener('click', () => {
      const col = h.getAttribute('data-sort');
      if (mediaSortColumn === col) {
        mediaSortDirection = mediaSortDirection === 'asc' ? 'desc' : 'asc';
      } else {
        mediaSortColumn = col;
        mediaSortDirection = 'desc';
      }
      
      // Update header visual state
      headers.forEach(header => {
        header.classList.remove('sorted-asc', 'sorted-desc');
        const icon = header.querySelector('i');
        if (icon) icon.setAttribute('data-lucide', 'arrow-down-up');
      });
      
      h.classList.add(mediaSortDirection === 'asc' ? 'sorted-asc' : 'sorted-desc');
      const curIcon = h.querySelector('i');
      if (curIcon) {
        curIcon.setAttribute('data-lucide', mediaSortDirection === 'asc' ? 'arrow-up' : 'arrow-down');
      }
      lucide.createIcons();
      
      // Re-populate Table
      const periodAData = filterDataByDate(rawData, document.getElementById('date-a-start').value, document.getElementById('date-a-end').value);
      populateMediaTable(periodAData);
    });
  });
}

// Date Formatter
function formatDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// Local Storage API Key Handlers
function loadApiKey() {
  const savedKey = localStorage.getItem('gemini_api_key');
  const statusIndicator = document.getElementById('api-key-status').querySelector('.status-indicator');
  const statusText = document.getElementById('api-key-status').querySelector('.status-text');
  const chatWarning = document.getElementById('chat-api-warning');

  if (savedKey) {
    document.getElementById('api-key-input').value = savedKey;
    statusIndicator.className = 'status-indicator status-connected';
    statusText.innerText = '설정 완료 (연결됨)';
    if (chatWarning) chatWarning.classList.add('hidden');
  } else {
    document.getElementById('api-key-input').value = '';
    statusIndicator.className = 'status-indicator status-disconnected';
    statusText.innerText = '연결되지 않음';
    if (chatWarning) chatWarning.classList.remove('hidden');
  }
}

function saveApiKey() {
  const key = document.getElementById('api-key-input').value.trim();
  if (!key) {
    alert('API Key를 입력하세요.');
    return;
  }
  localStorage.setItem('gemini_api_key', key);
  loadApiKey();
  alert('Gemini API Key가 저장되었습니다.');
}

function clearApiKey() {
  localStorage.removeItem('gemini_api_key');
  loadApiKey();
  alert('Gemini API Key가 삭제되었습니다.');
}

// Filter data within date ranges
function filterDataByDate(data, start, end) {
  return data.filter(row => row.date >= start && row.date <= end);
}

// Aggregation logic for a dataset
function aggregateData(filteredData) {
  const agg = {
    cost: 0,
    impressions: 0,
    clicks: 0,
    conversions: 0,
    revenue: 0,
    ctr: 0,
    cpc: 0,
    cpa: 0,
    roas: 0
  };

  filteredData.forEach(row => {
    agg.cost += row.cost;
    agg.impressions += row.impressions;
    agg.clicks += row.clicks;
    agg.conversions += row.conversions;
    agg.revenue += row.revenue;
  });

  if (agg.impressions > 0) {
    agg.ctr = (agg.clicks / agg.impressions) * 100;
  }
  if (agg.clicks > 0) {
    agg.cpc = agg.cost / agg.clicks;
  }
  if (agg.conversions > 0) {
    agg.cpa = agg.cost / agg.conversions;
  }
  if (agg.cost > 0) {
    agg.roas = (agg.revenue / agg.cost) * 100;
  }

  return agg;
}

// Update the entire Dashboard UI
function updateDashboard() {
  if (rawData.length === 0) return;

  const startA = document.getElementById('date-a-start').value;
  const endA = document.getElementById('date-a-end').value;
  const startB = document.getElementById('date-b-start').value;
  const endB = document.getElementById('date-b-end').value;
  const compareActive = document.getElementById('compare-toggle').checked;

  // Filter datasets
  const periodAData = filterDataByDate(rawData, startA, endA);
  const periodBData = compareActive ? filterDataByDate(rawData, startB, endB) : [];

  // Aggregate metrics
  const aggA = aggregateData(periodAData);
  const aggB = compareActive ? aggregateData(periodBData) : null;

  // 1. Render Card Values and Deltas
  renderKpiCards(aggA, aggB, compareActive);

  // 2. Draw Trend Line Charts
  drawTrendChart(periodAData, periodBData, compareActive);

  // 3. Draw Share Charts (Pie/Doughnut)
  drawShareCharts(periodAData);

  // 4. Populate Tables
  populateMediaTable(periodAData);
  populateSadaTable(periodAData);
}

// Render KPI card stats
function renderKpiCards(a, b, showCompare) {
  const metrics = [
    { id: 'roas', value: a.roas, unit: '%', decimals: 1, lowerIsBetter: false },
    { id: 'revenue', value: a.revenue, prefix: '₩', decimals: 0, lowerIsBetter: false },
    { id: 'cost', value: a.cost, prefix: '₩', decimals: 0, lowerIsBetter: false },
    { id: 'impressions', value: a.impressions, decimals: 0, lowerIsBetter: false },
    { id: 'clicks', value: a.clicks, decimals: 0, lowerIsBetter: false },
    { id: 'ctr', value: a.ctr, unit: '%', decimals: 3, lowerIsBetter: false },
    { id: 'cpc', value: a.cpc, prefix: '₩', decimals: 0, lowerIsBetter: true },
    { id: 'conversions', value: a.conversions, decimals: 0, lowerIsBetter: false },
    { id: 'cpa', value: a.cpa, prefix: '₩', decimals: 0, lowerIsBetter: true }
  ];

  metrics.forEach(m => {
    const cardValueEl = document.getElementById(`val-${m.id}`);
    const compareWrapper = document.getElementById(`compare-${m.id}`);

    // Set value
    let formattedVal = '';
    if (m.prefix) formattedVal += m.prefix;
    formattedVal += m.value.toLocaleString(undefined, { minimumFractionDigits: m.decimals, maximumFractionDigits: m.decimals });
    if (m.unit) formattedVal += m.unit;
    cardValueEl.innerText = formattedVal;

    // Comparison logic
    if (showCompare && b) {
      compareWrapper.classList.add('active');
      const bValue = b[m.id];
      let deltaPercent = 0;
      
      if (bValue > 0) {
        deltaPercent = ((m.value - bValue) / bValue) * 100;
      } else if (m.value > 0) {
        deltaPercent = 100; // infinite growth
      }

      let trendClass = 'trend-neutral';
      let trendArrow = 'arrow-right';

      if (deltaPercent > 0.01) {
        trendClass = m.lowerIsBetter ? 'trend-down' : 'trend-up';
        trendArrow = 'arrow-up-right';
      } else if (deltaPercent < -0.01) {
        trendClass = m.lowerIsBetter ? 'trend-up' : 'trend-down';
        trendArrow = 'arrow-down-right';
      }

      const trendEl = compareWrapper.querySelector('.compare-trend');
      trendEl.className = `compare-trend ${trendClass}`;
      trendEl.innerHTML = `<i data-lucide="${trendArrow}"></i> ${Math.abs(deltaPercent).toFixed(1)}%`;
    } else {
      compareWrapper.classList.remove('active');
    }
  });

  lucide.createIcons();
}

// Daily Data Aggregator helper for Trend Chart
function getDailyAggregates(data) {
  const map = {};
  data.forEach(row => {
    if (!map[row.date]) {
      map[row.date] = { cost: 0, revenue: 0 };
    }
    map[row.date].cost += row.cost;
    map[row.date].revenue += row.revenue;
  });
  
  // Sort dates
  return Object.keys(map).sort().map(date => ({
    date,
    cost: map[date].cost,
    revenue: map[date].revenue
  }));
}

// Draw Trend line chart (Cost & Revenue over time)
function drawTrendChart(dataA, dataB, showCompare) {
  const dailyA = getDailyAggregates(dataA);
  const dailyB = showCompare ? getDailyAggregates(dataB) : [];

  const labels = dailyA.map(d => d.date.substring(5)); // Show MM-DD
  const costsA = dailyA.map(d => Math.round(d.cost));
  const revenuesA = dailyA.map(d => Math.round(d.revenue));

  const ctx = document.getElementById('trendChart').getContext('2d');
  
  if (trendChart) {
    trendChart.destroy();
  }

  const datasets = [
    {
      label: '광고 비용 (Period A)',
      data: costsA,
      borderColor: 'rgba(6, 182, 212, 0.85)',
      backgroundColor: 'rgba(6, 182, 212, 0.05)',
      borderWidth: 2,
      fill: true,
      tension: 0.35,
      yAxisID: 'y'
    },
    {
      label: '전환값 (Period A)',
      data: revenuesA,
      borderColor: 'rgba(139, 92, 246, 0.85)',
      backgroundColor: 'rgba(139, 92, 246, 0.05)',
      borderWidth: 2,
      fill: true,
      tension: 0.35,
      yAxisID: 'y'
    }
  ];

  // If comparison is enabled, draw Period B as dotted lines
  if (showCompare && dailyB.length > 0) {
    // Aligned by relative index to overlay correctly if dates mismatch
    const costsB = dailyB.map(d => Math.round(d.cost));
    const revenuesB = dailyB.map(d => Math.round(d.revenue));

    datasets.push({
      label: '광고 비용 (Period B)',
      data: costsB,
      borderColor: 'rgba(6, 182, 212, 0.4)',
      borderDash: [5, 5],
      borderWidth: 1.5,
      fill: false,
      tension: 0.3,
      yAxisID: 'y'
    });

    datasets.push({
      label: '전환값 (Period B)',
      data: revenuesB,
      borderColor: 'rgba(139, 92, 246, 0.4)',
      borderDash: [5, 5],
      borderWidth: 1.5,
      fill: false,
      tension: 0.3,
      yAxisID: 'y'
    });
  }

  trendChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: labels,
      datasets: datasets
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: false // We use our own customized labels in CSS
        },
        tooltip: {
          mode: 'index',
          intersect: false,
          backgroundColor: '#111827',
          titleColor: '#f3f4f6',
          bodyColor: '#9ca3af',
          borderColor: 'rgba(255,255,255,0.08)',
          borderWidth: 1,
          padding: 12,
          callbacks: {
            label: function(context) {
              let label = context.dataset.label || '';
              if (label) label += ': ';
              if (context.parsed.y !== null) {
                label += '₩' + context.parsed.y.toLocaleString();
              }
              return label;
            }
          }
        }
      },
      scales: {
        y: {
          position: 'left',
          grid: { color: 'rgba(255,255,255,0.03)' },
          ticks: {
            color: '#9ca3af',
            font: { family: 'Outfit' },
            callback: value => '₩' + (value >= 1000000 ? (value/1000000) + 'M' : value.toLocaleString())
          }
        },
        x: {
          grid: { display: false },
          ticks: {
            color: '#9ca3af',
            font: { family: 'Outfit' }
          }
        }
      }
    }
  });
}

// Draw share doughnut charts (Cost and Revenue share by Media)
function drawShareCharts(dataA) {
  // Aggregate cost & revenue by Media
  const mediaAgg = {};
  dataA.forEach(row => {
    if (!mediaAgg[row.media]) {
      mediaAgg[row.media] = { cost: 0, revenue: 0 };
    }
    mediaAgg[row.media].cost += row.cost;
    mediaAgg[row.media].revenue += row.revenue;
  });

  const labels = Object.keys(mediaAgg);
  const costs = labels.map(m => Math.round(mediaAgg[m].cost));
  const revenues = labels.map(m => Math.round(mediaAgg[m].revenue));

  // Premium colors
  const backgroundColors = [
    'rgba(6, 182, 212, 0.75)',  // Cyan
    'rgba(139, 92, 246, 0.75)', // Violet
    'rgba(16, 185, 129, 0.75)', // Emerald
    'rgba(245, 158, 11, 0.75)',  // Amber
    'rgba(244, 63, 94, 0.75)'   // Rose
  ];
  const borderColors = [
    '#06b6d4', '#8b5cf6', '#10b981', '#f59e0b', '#f43f5e'
  ];

  // Cost Doughnut
  const ctxCost = document.getElementById('costShareChart').getContext('2d');
  if (costShareChart) costShareChart.destroy();
  costShareChart = new Chart(ctxCost, {
    type: 'doughnut',
    data: {
      labels: labels,
      datasets: [{
        data: costs,
        backgroundColor: backgroundColors,
        borderColor: borderColors,
        borderWidth: 1.5,
        hoverOffset: 12
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'right',
          labels: {
            color: '#9ca3af',
            font: { family: 'Inter', size: 11 },
            padding: 10
          }
        },
        tooltip: {
          backgroundColor: '#111827',
          titleColor: '#f3f4f6',
          bodyColor: '#9ca3af',
          borderColor: 'rgba(255,255,255,0.08)',
          borderWidth: 1,
          callbacks: {
            label: function(context) {
              const val = context.parsed;
              const total = context.dataset.data.reduce((acc, curr) => acc + curr, 0);
              const percentage = ((val / total) * 100).toFixed(1);
              return ` ${context.label}: ₩${val.toLocaleString()} (${percentage}%)`;
            }
          }
        }
      },
      cutout: '65%'
    }
  });

  // Revenue Doughnut
  const ctxRev = document.getElementById('revShareChart').getContext('2d');
  if (revShareChart) revShareChart.destroy();
  revShareChart = new Chart(ctxRev, {
    type: 'doughnut',
    data: {
      labels: labels,
      datasets: [{
        data: revenues,
        backgroundColor: backgroundColors,
        borderColor: borderColors,
        borderWidth: 1.5,
        hoverOffset: 12
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'right',
          labels: {
            color: '#9ca3af',
            font: { family: 'Inter', size: 11 },
            padding: 10
          }
        },
        tooltip: {
          backgroundColor: '#111827',
          titleColor: '#f3f4f6',
          bodyColor: '#9ca3af',
          borderColor: 'rgba(255,255,255,0.08)',
          borderWidth: 1,
          callbacks: {
            label: function(context) {
              const val = context.parsed;
              const total = context.dataset.data.reduce((acc, curr) => acc + curr, 0);
              const percentage = ((val / total) * 100).toFixed(1);
              return ` ${context.label}: ₩${val.toLocaleString()} (${percentage}%)`;
            }
          }
        }
      },
      cutout: '65%'
    }
  });
}

// Populate Media Performance Table (Sortable)
function populateMediaTable(dataA) {
  // Aggregate stats per media
  const mediaMap = {};
  dataA.forEach(row => {
    if (!mediaMap[row.media]) {
      mediaMap[row.media] = {
        media: row.media,
        cost: 0,
        impressions: 0,
        clicks: 0,
        conversions: 0,
        revenue: 0
      };
    }
    const item = mediaMap[row.media];
    item.cost += row.cost;
    item.impressions += row.impressions;
    item.clicks += row.clicks;
    item.conversions += row.conversions;
    item.revenue += row.revenue;
  });

  const mediaList = Object.values(mediaMap).map(m => {
    m.ctr = m.impressions > 0 ? (m.clicks / m.impressions) * 100 : 0;
    m.cpc = m.clicks > 0 ? m.cost / m.clicks : 0;
    m.cpa = m.conversions > 0 ? m.cost / m.conversions : 0;
    m.roas = m.cost > 0 ? (m.revenue / m.cost) * 100 : 0;
    return m;
  });

  // Sort list based on active column and direction
  mediaList.sort((a, b) => {
    let aVal = a[mediaSortColumn];
    let bVal = b[mediaSortColumn];
    
    // Sort strings alphabetically
    if (typeof aVal === 'string') {
      return mediaSortDirection === 'asc' ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
    }
    
    // Numbers
    return mediaSortDirection === 'asc' ? aVal - bVal : bVal - aVal;
  });

  // Calculate maximum values for highlighting top performers
  const maxRoas = Math.max(...mediaList.map(m => m.roas));
  const maxRevenue = Math.max(...mediaList.map(m => m.revenue));

  const tbody = document.getElementById('media-table-body');
  tbody.innerHTML = '';

  mediaList.forEach(m => {
    const tr = document.createElement('tr');
    
    // highlight cells for best visual UX
    const roasClass = m.roas === maxRoas ? 'num-col highlight-cell-green' : 'num-col';
    const revClass = m.revenue === maxRevenue ? 'num-col highlight-cell-purple' : 'num-col';

    tr.innerHTML = `
      <td style="font-weight: 600; color: var(--text-primary);">${m.media}</td>
      <td class="num-col">₩${Math.round(m.cost).toLocaleString()}</td>
      <td class="num-col">${Math.round(m.impressions).toLocaleString()}</td>
      <td class="num-col">${Math.round(m.clicks).toLocaleString()}</td>
      <td class="num-col">${m.ctr.toFixed(3)}%</td>
      <td class="num-col">₩${Math.round(m.cpc).toLocaleString()}</td>
      <td class="num-col">${Math.round(m.conversions).toLocaleString()}</td>
      <td class="num-col ${revClass}">₩${Math.round(m.revenue).toLocaleString()}</td>
      <td class="num-col">₩${Math.round(m.cpa).toLocaleString()}</td>
      <td class="${roasClass}">${m.roas.toFixed(1)}%</td>
    `;
    tbody.appendChild(tr);
  });
}

// Populate SA/DA performance table
function populateSadaTable(dataA) {
  const sadaMap = {};
  dataA.forEach(row => {
    // If SA/DA is empty/null/-, group it as '-'
    const key = row.sada === '-' ? '기타/미지정' : row.sada;
    if (!sadaMap[key]) {
      sadaMap[key] = {
        sada: key,
        cost: 0,
        impressions: 0,
        clicks: 0,
        conversions: 0,
        revenue: 0
      };
    }
    const item = sadaMap[key];
    item.cost += row.cost;
    item.impressions += row.impressions;
    item.clicks += row.clicks;
    item.conversions += row.conversions;
    item.revenue += row.revenue;
  });

  const sadaList = Object.values(sadaMap).map(s => {
    s.ctr = s.impressions > 0 ? (s.clicks / s.impressions) * 100 : 0;
    s.cpc = s.clicks > 0 ? s.cost / s.clicks : 0;
    s.cpa = s.conversions > 0 ? s.cost / s.conversions : 0;
    s.roas = s.cost > 0 ? (s.revenue / s.cost) * 100 : 0;
    return s;
  });

  // Display SA/DA table
  const tbody = document.getElementById('sada-table-body');
  tbody.innerHTML = '';
  sadaList.forEach(s => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td style="font-weight: 600; color: var(--text-primary);">${s.sada}</td>
      <td class="num-col">₩${Math.round(s.cost).toLocaleString()}</td>
      <td class="num-col">${Math.round(s.impressions).toLocaleString()}</td>
      <td class="num-col">${Math.round(s.clicks).toLocaleString()}</td>
      <td class="num-col">${s.ctr.toFixed(3)}%</td>
      <td class="num-col">₩${Math.round(s.cpc).toLocaleString()}</td>
      <td class="num-col">${Math.round(s.conversions).toLocaleString()}</td>
      <td class="num-col">₩${Math.round(s.revenue).toLocaleString()}</td>
      <td class="num-col">₩${Math.round(s.cpa).toLocaleString()}</td>
      <td class="num-col" style="font-weight: 600; color: var(--accent-cyan);">${s.roas.toFixed(1)}%</td>
    `;
    tbody.appendChild(tr);
  });
}

// Generate context data summary for AI prompt injections
function getDataSummaryContext() {
  const startA = document.getElementById('date-a-start').value;
  const endA = document.getElementById('date-a-end').value;
  const compareActive = document.getElementById('compare-toggle').checked;
  const startB = document.getElementById('date-b-start').value;
  const endB = document.getElementById('date-b-end').value;

  const dataA = filterDataByDate(rawData, startA, endA);
  const aggA = aggregateData(dataA);

  let summary = `현재 선택된 분석 기간(A): ${startA} ~ ${endA}\n`;
  summary += `[종합 퍼포먼스 지표 (A)]:\n`;
  summary += `- 광고비용: ₩${Math.round(aggA.cost).toLocaleString()}\n`;
  summary += `- 노출수: ${Math.round(aggA.impressions).toLocaleString()}회\n`;
  summary += `- 클릭수: ${Math.round(aggA.clicks).toLocaleString()}회\n`;
  summary += `- CTR: ${aggA.ctr.toFixed(3)}%\n`;
  summary += `- CPC: ₩${Math.round(aggA.cpc).toLocaleString()}\n`;
  summary += `- 전환수: ${Math.round(aggA.conversions).toLocaleString()}회\n`;
  summary += `- 전환값(매출): ₩${Math.round(aggA.revenue).toLocaleString()}\n`;
  summary += `- ROAS: ${aggA.roas.toFixed(1)}%\n`;
  summary += `- CPA: ₩${Math.round(aggA.cpa).toLocaleString()}\n\n`;

  if (compareActive) {
    const dataB = filterDataByDate(rawData, startB, endB);
    const aggB = aggregateData(dataB);
    summary += `비교 대상 기간(B): ${startB} ~ ${endB}\n`;
    summary += `[종합 퍼포먼스 지표 (B)]:\n`;
    summary += `- 광고비용: ₩${Math.round(aggB.cost).toLocaleString()}\n`;
    summary += `- ROAS: ${aggB.roas.toFixed(1)}%\n`;
    summary += `- 전환값: ₩${Math.round(aggB.revenue).toLocaleString()}\n`;
    summary += `- 전환수: ${Math.round(aggB.conversions).toLocaleString()}회\n\n`;
  }

  // Channel breakdown info
  summary += `[매체별 상세 지표 (A)]:\n`;
  const mediaMap = {};
  dataA.forEach(row => {
    if (!mediaMap[row.media]) mediaMap[row.media] = { cost: 0, revenue: 0, conversions: 0 };
    mediaMap[row.media].cost += row.cost;
    mediaMap[row.media].revenue += row.revenue;
    mediaMap[row.media].conversions += row.conversions;
  });

  Object.keys(mediaMap).forEach(m => {
    const cost = mediaMap[m].cost;
    const rev = mediaMap[m].revenue;
    const roas = cost > 0 ? (rev / cost) * 100 : 0;
    summary += `- ${m}: 광고비 ₩${Math.round(cost).toLocaleString()}, 전환값 ₩${Math.round(rev).toLocaleString()}, ROAS ${roas.toFixed(1)}%, 전환수 ${mediaMap[m].conversions}회\n`;
  });

  // SA/DA info
  summary += `\n[광고 구분별 상세 지표 (A)]:\n`;
  const sadaMap = {};
  dataA.forEach(row => {
    const k = row.sada === '-' ? '기타' : row.sada;
    if (!sadaMap[k]) sadaMap[k] = { cost: 0, revenue: 0 };
    sadaMap[k].cost += row.cost;
    sadaMap[k].revenue += row.revenue;
  });
  Object.keys(sadaMap).forEach(k => {
    const cost = sadaMap[k].cost;
    const rev = sadaMap[k].revenue;
    const roas = cost > 0 ? (rev / cost) * 100 : 0;
    summary += `- ${k}: 광고비 ₩${Math.round(cost).toLocaleString()}, ROAS ${roas.toFixed(1)}%\n`;
  });

  return summary;
}

// Generate AI Commentary using Gemini API
async function generateAiComments() {
  const apiKey = localStorage.getItem('gemini_api_key');
  const emptyState = document.querySelector('.ai-empty-state');
  const contentBox = document.getElementById('ai-comments-content');
  const loadingBox = document.getElementById('ai-comments-loading');

  // If no API Key, trigger local rule-based fallback analysis
  if (!apiKey) {
    showFallbackAnalysis();
    return;
  }

  // Show loading
  emptyState.classList.add('hidden');
  contentBox.classList.add('hidden');
  loadingBox.classList.remove('hidden');

  const context = getDataSummaryContext();
  const prompt = `당신은 전문 마케팅 분석 컨설턴트입니다. 다음 마케팅 데이터 요약을 기반으로, 마케팅 효율 진단 및 성과 개선을 위한 핵심 코멘트 리포트를 한국어로 작성해 주세요.

[데이터 요약]
${context}

[작성 가이드라인]
1. 세부 사항보다 비즈니스 관점의 핵심 인사이트에 집중해 작성해 주세요.
2. 마크다운 스타일을 사용하세요.
3. 다음 3가지 소제목을 반드시 포함하고, 세부 사항은 항목별 글머리 기호(•)로 논리정연하게 기술해 주세요:
   - ### 1. 핵심 퍼포먼스 요약
   - ### 2. 광고 채널별 효율성 진단 및 문제점
   - ### 3. 리포트 기간 대비 전략적 예산 재배분 및 개선 제안
4. 전문적이고 직설적인 마케터의 톤앤매너를 유지해 주세요.`;

  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }]
      })
    });

    if (!response.ok) {
      const errData = await response.json();
      throw new Error(errData.error?.message || 'API Call Failed');
    }

    const resData = await response.json();
    const markdownText = resData.candidates[0].content.parts[0].text;
    
    // Render markdown to HTML (simple custom parser)
    contentBox.innerHTML = renderMarkdown(markdownText);
    loadingBox.classList.add('hidden');
    contentBox.classList.remove('hidden');
  } catch (error) {
    console.error('Gemini Comments API error:', error);
    alert('AI 분석 중 오류가 발생했습니다: ' + error.message + '\n기본 알고리즘 리포트를 출력합니다.');
    showFallbackAnalysis();
  }
}

// Fallback Rule-based performance analysis
function showFallbackAnalysis() {
  const emptyState = document.querySelector('.ai-empty-state');
  const contentBox = document.getElementById('ai-comments-content');
  const loadingBox = document.getElementById('ai-comments-loading');

  emptyState.classList.add('hidden');
  loadingBox.classList.add('hidden');
  contentBox.classList.remove('hidden');

  const startA = document.getElementById('date-a-start').value;
  const endA = document.getElementById('date-a-end').value;
  const compareActive = document.getElementById('compare-toggle').checked;

  const dataA = filterDataByDate(rawData, startA, endA);
  const aggA = aggregateData(dataA);

  // Group media to find best and worst
  const mediaMap = {};
  dataA.forEach(row => {
    if (!mediaMap[row.media]) mediaMap[row.media] = { cost: 0, revenue: 0, conversions: 0 };
    mediaMap[row.media].cost += row.cost;
    mediaMap[row.media].revenue += row.revenue;
    mediaMap[row.media].conversions += row.conversions;
  });

  const mediaList = Object.keys(mediaMap).map(m => {
    const cost = mediaMap[m].cost;
    const rev = mediaMap[m].revenue;
    return {
      media: m,
      cost,
      revenue: rev,
      roas: cost > 0 ? (rev / cost) * 100 : 0,
      conversions: mediaMap[m].conversions
    };
  });

  // Sort by ROAS
  mediaList.sort((a,b) => b.roas - a.roas);
  const bestMedia = mediaList[0];
  const worstMedia = mediaList[mediaList.length - 1];

  // Sort by Cost
  const sortedByCost = [...mediaList].sort((a,b) => b.cost - a.cost);
  const highestSpendMedia = sortedByCost[0];

  // Compare metadata for period B
  let comparisonInsight = '';
  if (compareActive) {
    const startB = document.getElementById('date-b-start').value;
    const endB = document.getElementById('date-b-end').value;
    const dataB = filterDataByDate(rawData, startB, endB);
    const aggB = aggregateData(dataB);
    const roasDiff = aggA.roas - aggB.roas;
    const costDiff = ((aggA.cost - aggB.cost) / aggB.cost) * 100;
    
    comparisonInsight = `• <strong>기간 대비 성과 비교:</strong> 이전 기간(${startB}~${endB}) 대비 총 광고비 지출은 <strong>${costDiff.toFixed(1)}% ${costDiff > 0 ? '증가' : '감소'}</strong>했으며, 전체 ROAS 지표는 <strong>${roasDiff.toFixed(1)}%p ${roasDiff > 0 ? '개선' : '하락'}</strong>했습니다.<br>`;
  }

  // Format reports
  let html = `
    <p>💡 <em>[주의] Gemini API Key가 감지되지 않아 탑재된 내부 데이터 마이닝 알고리즘에 기초한 요약 보고서를 출력합니다. (우측 챗봇 및 AI 개인 맞춤 코멘트를 사용하려면 API Key를 등록해 주세요.)</em></p>
    
    <h3>1. 핵심 퍼포먼스 요약</h3>
    <ul>
      <li><strong>현재 분석 기간:</strong> ${startA} ~ ${endA} (총 ${dataA.length}개 로그 기록 분석 완료)</li>
      <li><strong>총 광고 집행 비용:</strong> ₩${Math.round(aggA.cost).toLocaleString()} 집행</li>
      <li><strong>총 발생 전환값:</strong> ₩${Math.round(aggA.revenue).toLocaleString()} (전체 누적 전환수: ${Math.round(aggA.conversions).toLocaleString()}건)</li>
      <li><strong>종합 ROAS 성과:</strong> 평균 <strong>${aggA.roas.toFixed(1)}%</strong>의 매출 환수율 기록</li>
      ${comparisonInsight}
    </ul>

    <h3>2. 광고 채널별 효율성 진단 및 문제점</h3>
    <ul>
      <li><strong>최고 효율 채널:</strong> <strong>${bestMedia.media}</strong>가 ROAS <strong>${bestMedia.roas.toFixed(1)}%</strong>를 달성하며 투입 대비 가장 우수한 수익 환수 효율을 나타내고 있습니다. (전환 매출액 ₩${Math.round(bestMedia.revenue).toLocaleString()} 기록)</li>
      <li><strong>최다 지출 채널:</strong> <strong>${highestSpendMedia.media}</strong>에 총 예산의 상당수인 ₩${Math.round(highestSpendMedia.cost).toLocaleString()}이 집행되어 전체 광고비 중 가장 높은 점유율을 차지하고 있습니다.</li>
      <li><strong>개선 요구 채널:</strong> <strong>${worstMedia.media}</strong>는 ROAS가 <strong>${worstMedia.roas.toFixed(1)}%</strong> 수준에 머물러 상대적으로 효율성이 극히 저하되어 있습니다. 즉각적인 예산 하향 조정 또는 크리에이티브 점검이 요구됩니다.</li>
    </ul>

    <h3>3. 리포트 기간 대비 전략적 예산 재배분 및 개선 제안</h3>
    <ul>
      <li><strong>예산 재배분 권고:</strong> 저효율 채널인 <strong>${worstMedia.media}</strong>에 할당된 마케팅 비용을 최소 20% 이상 감축하고, 이를 핵심 기여 매체인 <strong>${bestMedia.media}</strong>에 전방 배치하여 종합 ROAS를 극대화해야 합니다.</li>
      <li><strong>타겟팅 및 모니터링:</strong> 전반적으로 전환 성과가 주말과 평일 중 어느 쪽에 집중되어 있는지 일별 추이 차트를 모니터링하여 가변 입찰 전략을 병행하는 것이 이상적입니다.</li>
    </ul>
  `;

  contentBox.innerHTML = html;
}

// Custom Markdown rendering parser (Simple subsets converter)
function renderMarkdown(text) {
  let html = text;
  
  // Convert headers (### title)
  html = html.replace(/###\s*(.*)/g, '<h3>$1</h3>');
  
  // Convert bold texts (**bold**)
  html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
  
  // Convert inline codes (`code`)
  html = html.replace(/`(.*?)`/g, '<code>$1</code>');

  // Convert Bullet points (leading • or * or -)
  // Split into lines to parse lists safely
  const lines = html.split('\n');
  let inList = false;
  const processedLines = [];

  for (let line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('* ') || trimmed.startsWith('- ') || trimmed.startsWith('• ')) {
      const content = trimmed.substring(2);
      if (!inList) {
        processedLines.push('<ul>');
        inList = true;
      }
      processedLines.push(`<li>${content}</li>`);
    } else {
      if (inList) {
        processedLines.push('</ul>');
        inList = false;
      }
      if (trimmed.length > 0) {
        // Wrap normal lines in paragraph if they are not header or list
        if (!trimmed.startsWith('<h') && !trimmed.startsWith('<u') && !trimmed.startsWith('<l')) {
          processedLines.push(`<p>${trimmed}</p>`);
        } else {
          processedLines.push(trimmed);
        }
      }
    }
  }
  if (inList) {
    processedLines.push('</ul>');
  }

  return processedLines.join('\n');
}

// Chatbot messages helper
function appendChatMessage(sender, text, isMarkdown = false) {
  const chatArea = document.getElementById('chat-messages-area');
  const msgDiv = document.createElement('div');
  msgDiv.className = `message message-${sender}`;
  
  const contentDiv = document.createElement('div');
  contentDiv.className = 'message-content';
  
  if (isMarkdown) {
    contentDiv.innerHTML = renderMarkdown(text);
  } else {
    contentDiv.innerText = text;
  }
  
  msgDiv.appendChild(contentDiv);
  chatArea.appendChild(msgDiv);
  
  // Scroll to bottom
  chatArea.scrollTop = chatArea.scrollHeight;
}

// Chatbot Typing Animation Indicator
let typingIndicator = null;

function showTypingIndicator() {
  const chatArea = document.getElementById('chat-messages-area');
  if (typingIndicator) return;

  typingIndicator = document.createElement('div');
  typingIndicator.className = 'message message-bot';
  typingIndicator.innerHTML = `
    <div class="message-content typing-bubble">
      <span class="typing-dot"></span>
      <span class="typing-dot"></span>
      <span class="typing-dot"></span>
    </div>
  `;
  chatArea.appendChild(typingIndicator);
  chatArea.scrollTop = chatArea.scrollHeight;
}

function removeTypingIndicator() {
  if (typingIndicator) {
    typingIndicator.remove();
    typingIndicator = null;
  }
}

// Chat history manager
let chatSessionHistory = [];

async function handleSendMessage() {
  const inputField = document.getElementById('chat-input-field');
  const userText = inputField.value.trim();
  if (!userText) return;

  // Clear input field
  inputField.value = '';

  // Append user message to UI
  appendChatMessage('user', userText);

  // Check API Key
  const apiKey = localStorage.getItem('gemini_api_key');
  if (!apiKey) {
    setTimeout(() => {
      appendChatMessage('bot', 'API Key가 등록되어 있지 않습니다. 좌측 메뉴의 "Gemini API 설정" 영역에서 키를 입력한 뒤 시도해 주세요.');
    }, 500);
    return;
  }

  // Add typing indicator
  showTypingIndicator();

  // Construct Context prompt
  const dataContext = getDataSummaryContext();
  const systemPrompt = `당신은 마케팅 분석을 전담하는 데이터 분석 챗봇 에이전트입니다. 사용자는 raw_data.tsv 마케팅 로그 분석 결과 화면을 보고 있으며, 데이터에 관련된 질문을 수행하고 있습니다.

[현재 대시보드에 필터링 및 선택된 광고 성과 요약 데이터]
${dataContext}

[답변 원칙 및 규칙]
1. 반드시 대시보드 요약 데이터를 기반으로 질문에 부합하는 수치(광고비, 전환값, ROAS, 클릭수 등)를 직접 명시하여 객관적이고 정확하게 답변해 주세요.
2. 존댓말을 사용하여 마케팅 컨설턴트로서 친절하면서도 전문성이 느껴지게 대답하세요.
3. 텍스트는 간결하고 가독성 좋게 줄바꿈 및 글머리 기호(•), 강조(**텍스트**) 기법을 믹스하여 표현해 주세요.
4. 사용자의 질문에 맞춰서 성실하게 분석 코멘트를 제시해 주세요.`;

  // Build the message contents array for the Gemini API call
  // We feed it the current user message and pre-inject system instructions inside a user/model turn.
  // Standard chat api style:
  // system-prompt as part of standard structured user prompt:
  const promptMessage = `[시스템 지시사항]\n${systemPrompt}\n\n[사용자 질문]\n${userText}`;

  // Keep a small history (last 4 turns) to conserve token space and keep it lightweight
  chatSessionHistory.push({ role: 'user', parts: [{ text: promptMessage }] });

  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        contents: chatSessionHistory
      })
    });

    removeTypingIndicator();

    if (!response.ok) {
      const errData = await response.json();
      throw new Error(errData.error?.message || 'Chat Request Failed');
    }

    const resData = await response.json();
    const botReply = resData.candidates[0].content.parts[0].text;

    // Append response to UI
    appendChatMessage('bot', botReply, true);

    // Save model response to history
    chatSessionHistory.push({ role: 'model', parts: [{ text: botReply }] });

    // Truncate history to prevent token bloat
    if (chatSessionHistory.length > 8) {
      chatSessionHistory = chatSessionHistory.slice(chatSessionHistory.length - 8);
    }
  } catch (error) {
    removeTypingIndicator();
    console.error('Chat API Error:', error);
    appendChatMessage('bot', '죄송합니다. 챗봇 에이전트와 통신 도중 오류가 발생했습니다: ' + error.message);
  }
}

import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Title,
  Tooltip,
} from 'chart.js';
import { useCallback, useEffect, useState } from 'react';
import { Bar, Line } from 'react-chartjs-2';
import { postsApi } from '../api/client';
import { useToast } from '../context/ToastContext';
import type { DashboardAnalytics } from '../types';
import { formatExactDateTime } from '../utils/format';
import { Avatar } from './Avatar';
import { ReactionBadge } from './Icons';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
  Filler,
);

type ViewsPeriod = 'daily' | 'weekly' | 'monthly';
type ActivityTab = 'likes' | 'comments' | 'shares';

export function AnalyticsDashboard() {
  const { showToast } = useToast();
  const [data, setData] = useState<DashboardAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState<ViewsPeriod>('daily');
  const [activityTab, setActivityTab] = useState<ActivityTab>('likes');

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const res = await postsApi.getAnalytics();
      setData(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load analytics', true);
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  if (loading && !data) {
    return (
      <div className="fb-card p-8 text-center text-sm text-[#65676b]">
        Loading creator analytics...
      </div>
    );
  }

  if (!data) return null;

  const buckets =
    period === 'daily'
      ? data.views_daily
      : period === 'weekly'
        ? data.views_weekly
        : data.views_monthly;

  const viewsChartData = {
    labels: buckets.map((b) => b.label),
    datasets: [
      {
        label: 'Post Views',
        data: buckets.map((b) => b.count),
        borderColor: '#1877f2',
        backgroundColor: 'rgba(24, 119, 242, 0.14)',
        fill: true,
        tension: 0.35,
        pointRadius: 3,
      },
    ],
  };

  const locationChartData = {
    labels:
      data.views_by_location.length > 0
        ? data.views_by_location.map((l) => l.location)
        : ['No data'],
    datasets: [
      {
        label: 'Views by Location',
        data:
          data.views_by_location.length > 0
            ? data.views_by_location.map((l) => l.count)
            : [0],
        backgroundColor: '#1877f2',
        borderRadius: 6,
      },
    ],
  };

  const kpis = [
    { label: 'Total Posts', value: data.summary.total_posts, color: 'text-[#1877f2]' },
    { label: 'Total Views', value: data.summary.total_views, color: 'text-emerald-600' },
    { label: 'Reactions', value: data.summary.total_likes, color: 'text-rose-600' },
    { label: 'Comments', value: data.summary.total_comments, color: 'text-amber-600' },
    { label: 'Shares', value: data.summary.total_shares, color: 'text-purple-600' },
  ];

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="fb-card p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#050505]">Professional Dashboard</h2>
          <p className="text-xs text-[#65676b]">
            Audience insights, post views, and engagement activity
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAnalytics()}
          className="px-3.5 py-1.5 rounded-lg bg-[#e7f3ff] hover:bg-[#dbeafe] text-[#1877f2] text-xs font-semibold transition"
        >
          Refresh Insights
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {kpis.map((k) => (
          <div key={k.label} className="fb-card p-4">
            <div className="text-xs font-semibold text-[#65676b]">{k.label}</div>
            <div className={`text-2xl font-extrabold mt-1 ${k.color}`}>{k.value}</div>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 fb-card p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h3 className="text-base font-bold text-[#050505]">Post Views</h3>
            <div className="flex items-center gap-1 bg-[#f0f2f5] p-1 rounded-lg">
              {(['daily', 'weekly', 'monthly'] as ViewsPeriod[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriod(p)}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition ${
                    period === p
                      ? 'bg-white text-[#1877f2] shadow-xs'
                      : 'text-[#65676b] hover:text-[#050505]'
                  }`}
                >
                  {p === 'daily' ? 'Day-wise' : p === 'weekly' ? 'Week-wise' : 'Month-wise'}
                </button>
              ))}
            </div>
          </div>
          <div className="h-64">
            <Line
              data={viewsChartData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
              }}
            />
          </div>
        </div>

        <div className="lg:col-span-5 fb-card p-4 space-y-3">
          <h3 className="text-base font-bold text-[#050505]">Location-wise Views</h3>
          <div className="h-64">
            <Bar
              data={locationChartData}
              options={{
                indexAxis: 'y',
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: { x: { beginAtZero: true, ticks: { precision: 0 } } },
              }}
            />
          </div>
        </div>
      </div>

      {/* Engagement Activity */}
      <div className="fb-card p-4 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2 border-b border-[#e4e6eb] pb-3">
          <h3 className="text-base font-bold text-[#050505]">Engagement Activity</h3>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setActivityTab('likes')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                activityTab === 'likes'
                  ? 'bg-[#e7f3ff] text-[#1877f2]'
                  : 'text-[#65676b] hover:bg-[#f0f2f5]'
              }`}
            >
              Likes & Reactions ({data.likes_activity.length})
            </button>
            <button
              type="button"
              onClick={() => setActivityTab('comments')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                activityTab === 'comments'
                  ? 'bg-[#e7f3ff] text-[#1877f2]'
                  : 'text-[#65676b] hover:bg-[#f0f2f5]'
              }`}
            >
              Comments ({data.comments_activity.length})
            </button>
            <button
              type="button"
              onClick={() => setActivityTab('shares')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                activityTab === 'shares'
                  ? 'bg-[#e7f3ff] text-[#1877f2]'
                  : 'text-[#65676b] hover:bg-[#f0f2f5]'
              }`}
            >
              Shares ({data.shares_activity.length})
            </button>
          </div>
        </div>

        {activityTab === 'likes' && (
          <div className="divide-y divide-[#f0f2f5]">
            {data.likes_activity.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#65676b]">
                No reactions recorded yet.
              </p>
            ) : (
              data.likes_activity.map((item, idx) => (
                <div key={idx} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar
                      src={item.avatar_url}
                      name={item.full_name || item.username}
                      sizeClass="w-9 h-9"
                    />
                    <div className="min-w-0">
                      <div className="text-sm text-[#050505] flex items-center gap-1.5 flex-wrap">
                        <strong>{item.full_name || item.username}</strong>
                        <ReactionBadge type={item.reaction_type} size={16} />
                        <span className="text-[#65676b] truncate">
                          on "{item.post_caption}"
                        </span>
                      </div>
                      <div className="text-[11px] text-[#65676b]">
                        {formatExactDateTime(item.created_at)}
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activityTab === 'comments' && (
          <div className="divide-y divide-[#f0f2f5]">
            {data.comments_activity.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#65676b]">
                No comments recorded yet.
              </p>
            ) : (
              data.comments_activity.map((item, idx) => (
                <div key={idx} className="py-2.5 flex items-start gap-2.5">
                  <Avatar
                    src={item.avatar_url}
                    name={item.full_name || item.username}
                    sizeClass="w-9 h-9"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm text-[#050505]">
                      <strong>{item.full_name || item.username}</strong>{' '}
                      <span className="text-[#65676b]">commented on "{item.post_caption}":</span>
                    </div>
                    <div className="text-sm text-[#1c1e21] bg-[#f0f2f5] rounded-lg px-3 py-1.5 mt-1">
                      {item.text}
                    </div>
                    <div className="text-[11px] text-[#65676b] mt-1">
                      {formatExactDateTime(item.created_at)}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activityTab === 'shares' && (
          <div className="divide-y divide-[#f0f2f5]">
            {data.shares_activity.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#65676b]">
                No shares recorded yet.
              </p>
            ) : (
              data.shares_activity.map((item, idx) => (
                <div key={idx} className="py-2.5 flex items-start gap-2.5">
                  <Avatar
                    src={item.avatar_url}
                    name={item.full_name || item.username}
                    sizeClass="w-9 h-9"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm text-[#050505]">
                      <strong>{item.full_name || item.username}</strong>{' '}
                      <span className="text-[#65676b]">shared "{item.post_caption}"</span>
                    </div>
                    {item.share_caption && (
                      <div className="text-xs text-[#1c1e21] mt-0.5">{item.share_caption}</div>
                    )}
                    <div className="text-[11px] text-[#65676b] mt-0.5">
                      {formatExactDateTime(item.created_at)}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}

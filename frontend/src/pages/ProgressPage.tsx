import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
  BarChart3, TrendingUp, Clock, Flame, Target, CheckCircle, XCircle,
  Calendar, Award, ChevronLeft, BookOpen, Brain
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Progress, CircularProgress } from '../components/ui/Progress';
import { Badge } from '../components/ui/Badge';
import { progressApi, studyPlansApi } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { cn, formatDuration, formatDate, getRelativeTime, getModalityIcon, calculateMasteryColor, getMasteryLabel } from '../lib/utils';
import type { ProgressResponse, StudyPlanResponse } from '../types';

export function ProgressPage() {
  const { user, learning_profile } = useAuth();
  const navigate = useNavigate();
  const [progress, setProgress] = useState<ProgressResponse | null>(null);
  const [streak, setStreak] = useState<any>(null);
  const [heatmap, setHeatmap] = useState<any[]>([]);
  const [plans, setPlans] = useState<StudyPlanResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (user) loadData();
  }, [user]);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [progRes, streakRes, heatRes, plansRes] = await Promise.allSettled([
        progressApi.getDashboard(),
        progressApi.getStreak(),
        progressApi.getHeatmap(90),
        studyPlansApi.list(),
      ]);
      if (progRes.status === 'fulfilled') setProgress(progRes.value.data);
      if (streakRes.status === 'fulfilled') setStreak(streakRes.value.data);
      if (heatRes.status === 'fulfilled') setHeatmap(heatRes.value.data.heatmap || []);
      if (plansRes.status === 'fulfilled') setPlans(plansRes.value.data);
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-primary-500 border-t-transparent" />
      </div>
    );
  }

  const masteryPct = progress ? Math.round(progress.overall_mastery * 100) : 0;
  const correctPct = progress ? Math.round(progress.correct_rate * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Your Progress</h1>
          <p className="text-slate-500 dark:text-slate-400">Track mastery, streaks, and study patterns</p>
        </div>
        <Button variant="outline" onClick={() => navigate('/dashboard')} className="gap-2">
          <ChevronLeft className="h-4 w-4" /> Dashboard
        </Button>
      </div>

      {/* Top Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="flex items-center gap-4">
          <CircularProgress value={masteryPct} size={72} variant={masteryPct >= 70 ? 'success' : 'primary'} />
          <div>
            <p className="text-sm text-slate-500 dark:text-slate-400">Overall Mastery</p>
            <p className="text-2xl font-bold text-slate-900 dark:text-white">{masteryPct}%</p>
            <p className="text-xs text-slate-500">{getMasteryLabel(masteryPct / 100)}</p>
          </div>
        </Card>
        <Card>
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400 flex items-center justify-center">
              <Target className="h-5 w-5" />
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400">Topics Studied</p>
          </div>
          <p className="text-3xl font-bold text-slate-900 dark:text-white">{progress?.topics_studied || 0}</p>
        </Card>
        <Card>
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-xl bg-green-100 text-green-600 dark:bg-green-900/30 dark:text-green-400 flex items-center justify-center">
              <CheckCircle className="h-5 w-5" />
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400">Accuracy</p>
          </div>
          <p className="text-3xl font-bold text-slate-900 dark:text-white">{correctPct}%</p>
          <p className="text-xs text-slate-500">{progress?.total_questions_attempted || 0} questions attempted</p>
        </Card>
        <Card>
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-xl bg-orange-100 text-orange-600 dark:bg-orange-900/30 dark:text-orange-400 flex items-center justify-center">
              <Flame className="h-5 w-5" />
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400">Current Streak</p>
          </div>
          <p className="text-3xl font-bold text-slate-900 dark:text-white">{progress?.current_streak_days || 0} <span className="text-base font-medium text-slate-500">days</span></p>
          <p className="text-xs text-slate-500">{progress?.total_study_hours?.toFixed(1) || 0}h total study time</p>
        </Card>
      </div>

      {/* Mastery per topic */}
      <div className="grid lg:grid-cols-2 gap-6">
        <Card>
          <div className="p-5 border-b border-slate-200 dark:border-slate-800">
            <h2 className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Brain className="h-5 w-5 text-primary-600" /> Topic Mastery
            </h2>
          </div>
          <div className="p-5">
            {progress && Object.keys(progress.topic_mastery).length > 0 ? (
              <div className="space-y-4">
                {Object.entries(progress.topic_mastery).map(([topicId, mastery]) => {
                  // Find topic name from plans if available
                  let name = topicId.slice(0, 8);
                  for (const plan of plans) {
                    const pt = plan.planned_topics.find(p => p.topic_id === topicId);
                    if (pt?.topic_name) { name = pt.topic_name; break; }
                  }
                  return (
                    <div key={topicId}>
                      <div className="flex justify-between text-sm mb-1">
                        <span className="font-medium text-slate-700 dark:text-slate-300 truncate">{name}</span>
                        <span className={calculateMasteryColor(mastery)}>{Math.round(mastery * 100)}%</span>
                      </div>
                      <Progress value={mastery * 100} size="sm" variant={mastery >= 0.7 ? 'success' : mastery >= 0.4 ? 'warning' : 'danger'} />
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-center py-10 text-slate-500 dark:text-slate-400">
                <BookOpen className="h-10 w-10 mx-auto mb-3 opacity-40" />
                <p>No topic progress yet. Start a study session!</p>
                <Button className="mt-4" onClick={() => navigate('/dashboard')}>Go to Dashboard</Button>
              </div>
            )}
          </div>
        </Card>

        {/* Study Profile */}
        <div className="space-y-6">
          {learning_profile && (
            <Card>
              <div className="p-5 border-b border-slate-200 dark:border-slate-800">
                <h2 className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <span className="text-xl">{getModalityIcon(learning_profile.primary_modality)}</span> Your Learning Profile
                </h2>
              </div>
              <div className="p-5 space-y-4">
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <InfoRow label="Primary Modality" value={learning_profile.primary_modality} />
                  <InfoRow label="Explanation Style" value={learning_profile.explanation_style} />
                  <InfoRow label="Working Memory" value={learning_profile.working_memory_capacity} />
                  <InfoRow label="Attention Span" value={`${learning_profile.attention_span_minutes} min`} />
                </div>
                <div className="space-y-2">
                  {[
                    { label: 'Visual', value: learning_profile.visual },
                    { label: 'Auditory', value: learning_profile.auditory },
                    { label: 'Reading', value: learning_profile.reading_writing },
                    { label: 'Kinesthetic', value: learning_profile.kinesthetic },
                  ].map(item => (
                    <div key={item.label} className="flex items-center gap-3">
                      <span className="w-20 text-xs text-slate-500">{item.label}</span>
                      <Progress value={item.value * 100} size="sm" variant="primary" className="flex-1" />
                      <span className="w-10 text-xs text-right text-slate-600 dark:text-slate-400">{Math.round(item.value * 100)}%</span>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2 pt-2">
                  {learning_profile.prefers_analogies && <Badge variant="primary">Loves analogies</Badge>}
                  {learning_profile.prefers_examples && <Badge variant="primary">Learns by example</Badge>}
                  {learning_profile.prefers_step_by_step && <Badge variant="primary">Step-by-step</Badge>}
                  {learning_profile.prefers_big_picture_first && <Badge variant="primary">Big picture first</Badge>}
                </div>
              </div>
            </Card>
          )}

          {/* Milestones */}
          {streak && (
            <Card>
              <div className="p-5 border-b border-slate-200 dark:border-slate-800">
                <h2 className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Award className="h-5 w-5 text-yellow-500" /> Streak Milestones
                </h2>
              </div>
              <div className="p-5">
                <div className="grid grid-cols-2 gap-2">
                  {streak.milestones?.map((m: any) => (
                    <div key={m.days} className={cn(
                      'flex items-center gap-2 p-2 rounded-lg text-sm',
                      m.achieved ? 'bg-yellow-50 text-yellow-800 dark:bg-yellow-900/20 dark:text-yellow-300' : 'bg-slate-50 text-slate-400 dark:bg-slate-800/50'
                    )}>
                      {m.achieved ? <CheckCircle className="h-4 w-4" /> : <Clock className="h-4 w-4" />}
                      <span>{m.name}</span>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          )}
        </div>
      </div>

      {/* Recent Activity */}
      <Card>
        <div className="p-5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-primary-600" /> Recent Activity
          </h2>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {progress && progress.recent_activity.length > 0 ? (
            progress.recent_activity.map((activity, i) => (
              <div key={i} className="p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  {activity.is_correct
                    ? <CheckCircle className="h-5 w-5 text-green-500" />
                    : <XCircle className="h-5 w-5 text-red-500" />}
                  <div>
                    <p className="font-medium text-slate-900 dark:text-white">{activity.topic_name}</p>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      {activity.is_correct ? 'Correct' : 'Incorrect'} • {activity.time_taken_seconds}s • {getRelativeTime(activity.created_at)}
                    </p>
                  </div>
                </div>
                <Badge variant={activity.is_correct ? 'success' : 'danger'}>
                  {activity.is_correct ? '+ Mastery' : 'Review'}
                </Badge>
              </div>
            ))
          ) : (
            <div className="p-10 text-center text-slate-500 dark:text-slate-400">
              <TrendingUp className="h-10 w-10 mx-auto mb-3 opacity-40" />
              <p>No activity yet. Answer some questions to see your progress here.</p>
            </div>
          )}
        </div>
      </Card>

      {/* Heatmap */}
      {heatmap.length > 0 && (
        <Card>
          <div className="p-5 border-b border-slate-200 dark:border-slate-800">
            <h2 className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Calendar className="h-5 w-5 text-primary-600" /> Study Heatmap (last 90 days)
            </h2>
          </div>
          <div className="p-5">
            <div className="flex flex-wrap gap-1">
              {heatmap.map((day: any) => (
                <div
                  key={day.date}
                  title={`${day.date}: ${day.count} questions`}
                  className={cn(
                    'w-4 h-4 rounded-sm',
                    day.intensity === 1 && 'bg-green-200 dark:bg-green-900/40',
                    day.intensity === 2 && 'bg-green-400 dark:bg-green-700',
                    day.intensity === 3 && 'bg-green-600',
                    day.intensity === 4 && 'bg-green-800',
                  )}
                />
              ))}
            </div>
            <p className="text-xs text-slate-500 mt-3">Each square = a study day. Darker = more questions answered.</p>
          </div>
        </Card>
      )}
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50">
      <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
      <p className="font-medium text-slate-900 dark:text-white capitalize">{value}</p>
    </div>
  );
}
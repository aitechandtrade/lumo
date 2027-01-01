import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link, useNavigate } from 'react-router-dom';
import { 
  Brain, BookOpen, FlaskConical, Target, BarChart3, Upload, 
  Calendar, Clock, TrendingUp, Sparkles, ArrowRight, CheckCircle,
  FileText, PlayCircle, RefreshCw, Settings
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Progress } from '../components/ui/Progress';
import { Badge } from '../components/ui/Badge';
import { Avatar } from '../components/ui/Avatar';
import { Modal } from '../components/ui/Modal';
import { documentsApi, studyPlansApi, progressApi, learningStyleApi } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { cn, formatDuration, getModalityIcon, getModalityColor, getMasteryLabel, calculateMasteryColor } from '../lib/utils';
import toast from 'react-hot-toast';
import type { DocumentStatusResponse, StudyPlanResponse, PlannedTopicResponse, LearningStyleProfileResponse, ProgressResponse } from '../types';

export function Dashboard() {
  const { user, learning_profile, isLoading: authLoading } = useAuth();
  const navigate = useNavigate();
  
  const [documents, setDocuments] = useState<DocumentStatusResponse[]>([]);
  const [studyPlans, setStudyPlans] = useState<StudyPlanResponse[]>([]);
  const [progress, setProgress] = useState<ProgressResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [generatingPlan, setGeneratingPlan] = useState<string | null>(null);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'plan' | 'documents'>('overview');

  // Load data
  useEffect(() => {
    if (user) {
      loadAllData();
    }
  }, [user]);

  const loadAllData = async () => {
    setIsLoading(true);
    try {
      const [docsRes, plansRes, progRes] = await Promise.allSettled([
        documentsApi.list(),
        studyPlansApi.list(),
        progressApi.getDashboard(),
      ]);
      
      if (docsRes.status === 'fulfilled') setDocuments(docsRes.value.data);
      if (plansRes.status === 'fulfilled') setStudyPlans(plansRes.value.data);
      if (progRes.status === 'fulfilled') setProgress(progRes.value.data);
    } catch (error) {
      console.error('Failed to load dashboard data:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleViewTopics = async (doc: DocumentStatusResponse) => {
    try {
      const res = await documentsApi.getTopics(doc.id);
      const topics = res.data || [];
      toast.success(`${topics.length} topics found for "${doc.filename}"`);
    } catch (error: any) {
      toast.error(error.message || 'Failed to load topics');
    }
  };

  const handleFileSelect = (file: File) => {
    setSelectedFile(file);
  };

  const handleUpload = async () => {
    if (!selectedFile) return;
    setUploading(true);
    try {
      await uploadAndTrack(selectedFile);
      setShowUploadModal(false);
      setSelectedFile(null);
    } catch (error: any) {
      toast.error(error.message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleUseSample = async () => {
    setUploading(true);
    try {
      const res = await fetch('/samples/biology-101-syllabus.md');
      const text = await res.text();
      const file = new File([text], 'biology-101-syllabus.md', { type: 'text/markdown' });
      await uploadAndTrack(file);
      setShowUploadModal(false);
      setSelectedFile(null);
    } catch (error: any) {
      toast.error(error.message || 'Could not load the sample syllabus');
    } finally {
      setUploading(false);
    }
  };

  const uploadAndTrack = async (file: File) => {
    const res = await documentsApi.upload(file);
    const docId = res.data.id;
    toast.success('Syllabus uploaded! Your Study Twin is reading it...');

    // Process synchronously on the server, then surface the result
    const statusRes = await documentsApi.process(docId);
    if (statusRes.data.status === 'failed') {
      throw new Error(statusRes.data.error || 'Processing failed');
    }
    toast.success(`Knowledge extracted — ${statusRes.data.topics_extracted} topics mapped! 📚`);
    await loadAllData();
  };

  const handleGeneratePlan = async (docIds: string[]) => {
    setGeneratingPlan('generating');
    try {
      const res = await studyPlansApi.generate({
        document_ids: docIds,
        hours_per_week: 10,
        plan_name: 'My Study Plan',
      });
      toast.success('Study plan generated! 🎉');
      navigate(`/study?plan=${res.data.id}`);
    } catch (error: any) {
      toast.error(error.message || 'Failed to generate plan');
    } finally {
      setGeneratingPlan(null);
    }
  };

  const currentPlan = studyPlans[0];
  const nextTopic = currentPlan?.planned_topics.find(t => t.status === 'pending' || t.status === 'in_progress');
  const completedTopics = currentPlan?.planned_topics.filter(t => t.status === 'completed').length || 0;
  const totalTopics = currentPlan?.planned_topics.length || 0;

  const modality = learning_profile?.primary_modality || 'visual';
  const modalityIcon = getModalityIcon(modality);

  if (authLoading || isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-primary-500 border-t-transparent" />
      </div>
    );
  }

  if (!learning_profile) {
    return (
      <div className="max-w-2xl mx-auto text-center py-20">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-6"
        >
          <div className="w-24 h-24 mx-auto rounded-2xl bg-gradient-to-br from-primary-600 to-accent-600 flex items-center justify-center">
            <Brain className="h-12 w-12 text-white" />
          </div>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white">
            Meet Your Study Twin
          </h1>
          <p className="text-slate-600 dark:text-slate-400 text-lg">
            First, let's discover how YOU learn best. Takes 2 minutes.
          </p>
          <Button onClick={() => navigate('/quiz')} size="xl" className="gap-3">
            <Sparkles className="h-5 w-5" />
            Take Learning Style Quiz
          </Button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Hero Section - Study Twin Reveal */}
      <motion.section
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary-600 via-primary-700 to-accent-700 p-8 lg:p-12 text-white"
      >
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-from)_0%,_transparent_70%)] opacity-20" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_bottom_left,_var(--tw-gradient-to)_0%,_transparent_70%)] opacity-20" />
        
        <div className="relative flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
          <div className="flex-1 max-w-2xl">
            <div className="flex items-center gap-3 mb-4">
              <span className="px-3 py-1 rounded-full bg-white/20 text-sm font-medium backdrop-blur">
                <Sparkles className="h-3 w-3 inline mr-1" /> Your Study Twin is Ready
              </span>
            </div>
            <h1 className="text-4xl lg:text-5xl font-bold tracking-tight mb-4">
              Meet <span className="bg-gradient-to-r from-yellow-200 to-white bg-clip-text text-transparent">{modalityIcon} {modality.charAt(0).toUpperCase() + modality.slice(1)} Twin</span>
            </h1>
            <p className="text-xl text-primary-100 mb-6 max-w-xl">
              Your personalized AI tutor that adapts to how <strong>YOU</strong> learn. 
              {learning_profile.explanation_style === 'analogy' && 'I\'ll use analogies and examples.'}
              {learning_profile.explanation_style === 'structured' && 'I\'ll break things down step-by-step.'}
              {learning_profile.explanation_style === 'conceptual' && 'I\'ll start with the big picture.'}
              {learning_profile.explanation_style === 'concrete' && 'I\'ll keep it practical and concrete.'}
            </p>
            
            <div className="flex flex-wrap items-center gap-4">
              <Badge variant="primary" className="gap-2" dot>
                <span className="text-lg">{modalityIcon}</span>
                {modality.charAt(0).toUpperCase() + modality.slice(1)} Learner
              </Badge>
              <Badge variant="outline" className="gap-2" dot>
                {learning_profile.working_memory_capacity.charAt(0).toUpperCase() + learning_profile.working_memory_capacity.slice(1)} Working Memory
              </Badge>
              <Badge variant="outline" className="gap-2" dot>
                {learning_profile.attention_span_minutes} min Attention Span
              </Badge>
            </div>
          </div>
          
          <div className="relative">
            <Avatar 
              name={`${modality} Twin`} 
              size="2xl" 
              status="online" 
              className="bg-gradient-to-br from-primary-400 to-accent-400"
            />
            <div className="absolute -bottom-4 -right-4 w-24 h-24 rounded-full bg-gradient-to-br from-yellow-400 to-orange-400 animate-pulse opacity-50 blur-2xl" />
          </div>
        </div>
      </motion.section>

      {/* Stats Row */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="grid grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <StatCard 
          icon={BookOpen} 
          value={totalTopics} 
          label="Topics in Plan" 
          subtext={`${completedTopics} completed`}
          iconColor="text-blue-600 bg-blue-100 dark:bg-blue-900/30 dark:text-blue-400"
        />
        <StatCard 
          icon={TrendingUp} 
          value={progress ? Math.round(progress.overall_mastery * 100) + '%' : '0%'} 
          label="Overall Mastery"
          subtext={progress ? `${progress.topics_studied} topics studied` : 'Start your first topic'}
          iconColor="text-green-600 bg-green-100 dark:bg-green-900/30 dark:text-green-400"
        />
        <StatCard 
          icon={Clock} 
          value={progress ? progress.total_study_hours.toFixed(1) + 'h' : '0h'} 
          label="Study Time"
          subtext={progress ? `${progress.current_streak_days} day streak` : 'Begin your streak'}
          iconColor="text-purple-600 bg-purple-100 dark:bg-purple-900/30 dark:text-purple-400"
        />
        <StatCard 
          icon={FlaskConical} 
          value={progress ? progress.total_questions_attempted : '0'} 
          label="Questions Done"
          subtext={progress ? `${Math.round(progress.correct_rate * 100)}% correct` : 'Practice makes perfect'}
          iconColor="text-orange-600 bg-orange-100 dark:bg-orange-900/30 dark:text-orange-400"
        />
      </motion.div>

      {/* Ready-to-plan banner */}
      {!currentPlan && documents.some(d => d.status === 'completed') && (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mb-6">
          <Card className="border-primary-200 dark:border-primary-800 bg-gradient-to-r from-primary-50 to-accent-50 dark:from-primary-900/20 dark:to-accent-900/20">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h3 className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-primary-600" />
                  Your syllabus is ready
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                  {documents.filter(d => d.status === 'completed').reduce((sum, d) => sum + d.topics_extracted, 0)} topics extracted.
                  Generate a study plan tuned to your {learning_profile?.primary_modality || 'personal'} learning style.
                </p>
              </div>
              <Button
                onClick={() => handleGeneratePlan(documents.filter(d => d.status === 'completed').map(d => d.id))}
                loading={generatingPlan === 'generating'}
                className="gap-2 shrink-0"
              >
                <Target className="h-4 w-4" />
                Generate My Study Plan
              </Button>
            </div>
          </Card>
        </motion.div>
      )}

      {/* Tabs */}
      <div className="border-b border-slate-200 dark:border-slate-800">
        <nav className="flex gap-4 -mb-px" aria-label="Dashboard sections">
          {[
            { id: 'overview', label: 'Overview', icon: BookOpen },
            { id: 'plan', label: 'Study Plan', icon: Target },
            { id: 'documents', label: 'Documents', icon: FileText },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={cn(
                'flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 rounded-t-lg transition-all',
                activeTab === tab.id
                  ? 'border-primary-500 text-primary-600 dark:text-primary-400'
                  : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
              )}
            >
              <tab.icon className="h-4 w-4" />
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      {/* Tab Content */}
      <AnimatePresence mode="wait">
        {activeTab === 'overview' && (
          <motion.div key="overview" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
            {currentPlan ? (
              <>
                {/* Next Up */}
                <motion.section
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mb-8"
                >
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-xl font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                      <PlayCircle className="h-5 w-5 text-primary-600" />
                      Up Next
                    </h2>
                    <Link to={`/study?plan=${currentPlan.id}`} className="text-sm text-primary-600 hover:text-primary-700 font-medium flex items-center gap-1">
                      View Plan <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                  {nextTopic ? (
                    <Card variant="hover" className="border-l-4 border-primary-500">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-2">
                            <span className="text-lg">{getModalityIcon(nextTopic.resources[0]?.modality || modality)}</span>
                            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{nextTopic.topic_name}</h3>
                          </div>
                          <p className="text-slate-600 dark:text-slate-400 mb-3">
                            {nextTopic.resources[0]?.title || 'Start your personalized study session'}
                          </p>
                          <div className="flex items-center gap-4 text-sm text-slate-500 dark:text-slate-400">
                            <span className="flex items-center gap-1"><Clock className="h-4 w-4" /> {formatDuration(nextTopic.estimated_minutes)}</span>
                            <span className="flex items-center gap-1"><TrendingUp className="h-4 w-4" /> {Math.round(nextTopic.mastery_target * 100)}% target</span>
                          </div>
                        </div>
                        <Button onClick={() => navigate(`/study?plan=${currentPlan.id}`)} className="shrink-0">
                          <PlayCircle className="h-4 w-4" />
                          Start Session
                        </Button>
                      </div>
                    </Card>
                  ) : (
                    <Card className="text-center py-12">
                      <CheckCircle className="h-12 w-12 mx-auto text-green-500 mb-4" />
                      <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-2">All caught up! 🎉</h3>
                      <p className="text-slate-600 dark:text-slate-400">No pending topics. Generate a new plan or take a practice exam.</p>
                    </Card>
                  )}
                </motion.section>

                {/* Quick Actions */}
                <motion.section
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 }}
                  className="grid md:grid-cols-3 gap-4"
                >
                  <QuickActionCard
                    icon={PlayCircle}
                    title="Study Session"
                    description="Continue your personalized adaptive study session"
                    onClick={() => navigate(`/study?plan=${currentPlan.id}`)}
                    iconColor="text-primary-600 bg-primary-100 dark:bg-primary-900/30 dark:text-primary-400"
                  />
                  <QuickActionCard
                    icon={FlaskConical}
                    title="Practice Exam"
                    description="Generate a timed exam with personalized review"
                    onClick={() => navigate(`/exams?plan=${currentPlan.id}`)}
                    iconColor="text-green-600 bg-green-100 dark:bg-green-900/30 dark:text-green-400"
                  />
                  <QuickActionCard
                    icon={Target}
                    title="Explain Concept"
                    description="Get any concept explained in your learning style"
                    onClick={() => navigate('/explain')}
                    iconColor="text-purple-600 bg-purple-100 dark:bg-purple-900/30 dark:text-purple-400"
                  />
                </motion.section>
              </>
            ) : (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="text-center py-20"
              >
                <Card className="max-w-xl mx-auto">
                  <div className="space-y-6">
                    <div className="w-20 h-20 mx-auto rounded-2xl bg-gradient-to-br from-primary-600 to-accent-600 flex items-center justify-center">
                      <FileText className="h-10 w-10 text-white" />
                    </div>
                    <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Upload Your Syllabus</h2>
                    <p className="text-slate-600 dark:text-slate-400">
                      Drag & drop a PDF syllabus, textbook chapter, or course outline. 
                      Your Study Twin will extract topics and generate a personalized plan.
                    </p>
                    <Button onClick={() => setShowUploadModal(true)} size="lg" className="gap-2 w-full">
                      <Upload className="h-5 w-5" />
                      Upload Document
                    </Button>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Supports PDF, DOCX, TXT, MD • Max 10MB
                    </p>
                  </div>
                </Card>
              </motion.div>
            )}
          </motion.div>
        )}

        {activeTab === 'plan' && (
          <motion.div key="plan" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
            {currentPlan ? (
              <>
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{currentPlan.name}</h2>
                    <p className="text-slate-600 dark:text-slate-400">
                      {currentPlan.planned_topics.length} topics • {currentPlan.total_estimated_hours.toFixed(1)}h estimated • {formatDuration(currentPlan.hours_per_week * 60)}/week
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" onClick={() => navigate(`/study?plan=${currentPlan.id}`)}>
                      <PlayCircle className="h-4 w-4" /> Continue
                    </Button>
                    <Button variant="outline" onClick={() => navigate(`/exams?plan=${currentPlan.id}`)}>
                      <FlaskConical className="h-4 w-4" /> Practice Exam
                    </Button>
                  </div>
                </div>

                {/* Plan Timeline */}
                <div className="space-y-4">
                  {currentPlan.planned_topics.map((topic, index) => (
                    <PlanTopicCard key={topic.id} topic={topic} index={index} />
                  ))}
                </div>
              </>
            ) : (
              <EmptyState 
                icon={Target} 
                title="No Study Plan Yet" 
                description="Upload a document and generate your first personalized study plan"
                actionLabel="Upload Document"
                onAction={() => setShowUploadModal(true)}
              />
            )}
          </motion.div>
        )}

        {activeTab === 'documents' && (
          <motion.div key="documents" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Your Documents</h2>
              <Button onClick={() => setShowUploadModal(true)} className="gap-2">
                <Upload className="h-4 w-4" /> Upload
              </Button>
            </div>

            {documents.length > 0 ? (
              <div className="space-y-4">
                {documents.map(doc => (
                  <DocumentCard key={doc.id} document={doc} onDelete={loadAllData} onViewTopics={handleViewTopics} />
                ))}
              </div>
            ) : (
              <EmptyState 
                icon={FileText} 
                title="No Documents Yet" 
                description="Upload your syllabus, textbook chapters, or course outlines to get started"
                actionLabel="Upload First Document"
                onAction={() => setShowUploadModal(true)}
              />
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Upload Modal */}
      <Modal
        isOpen={showUploadModal}
        onClose={() => { setShowUploadModal(false); setSelectedFile(null); }}
        title="Upload Document"
        description="Drag & drop or click to select a PDF, DOCX, TXT, or MD file"
        size="md"
      >
        <div className="space-y-4">
          <div
            className={cn(
              'border-2 border-dashed rounded-xl p-8 text-center transition-colors',
              selectedFile ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20' : 'border-slate-300 dark:border-slate-700 hover:border-primary-400'
            )}
            onClick={() => document.getElementById('file-input')?.click()}
            onDragOver={(e) => { e.preventDefault(); }}
            onDrop={(e) => { e.preventDefault(); if (e.dataTransfer.files[0]) handleFileSelect(e.dataTransfer.files[0]); }}
          >
            <input
              id="file-input"
              type="file"
              accept=".pdf,.docx,.txt,.md"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFileSelect(f); }}
              className="hidden"
            />
            <Upload className="h-12 w-12 mx-auto text-slate-400 mb-4" />
            {selectedFile ? (
              <>
                <p className="font-medium text-slate-900 dark:text-white">{selectedFile.name}</p>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
                </p>
              </>
            ) : (
              <>
                <p className="text-lg font-medium text-slate-900 dark:text-white">Drag & drop your file here</p>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">or click to browse</p>
              </>
            )}
          </div>

          <div className="flex items-center justify-center">
            <Button variant="ghost" size="sm" onClick={handleUseSample} loading={uploading && !selectedFile} className="gap-2 text-primary-600 dark:text-primary-400">
              <Sparkles className="h-4 w-4" />
              No file handy? Try the sample Biology 101 syllabus
            </Button>
          </div>
          
          {selectedFile && (
            <div className="flex justify-end gap-3">
              <Button variant="ghost" onClick={() => setSelectedFile(null)}>Remove</Button>
              <Button onClick={handleUpload} loading={uploading} className="gap-2">
                <Upload className="h-4 w-4" />
                {uploading ? 'Processing...' : 'Upload & Process'}
              </Button>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}

// Helper Components
function StatCard({ icon: Icon, value, label, subtext, iconColor }: {
  icon: React.ComponentType<{ className?: string }>;
  value: string | number;
  label: string;
  subtext: string;
  iconColor: string;
}) {
  return (
    <Card>
      <div className="flex items-start gap-4">
        <div className={cn('w-12 h-12 rounded-xl flex items-center justify-center', iconColor)}>
          <Icon className="h-6 w-6" />
        </div>
        <div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white">{value}</p>
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">{label}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">{subtext}</p>
        </div>
      </div>
    </Card>
  );
}

function QuickActionCard({ icon: Icon, title, description, onClick, iconColor }: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  onClick: () => void;
  iconColor: string;
}) {
  return (
    <Card variant="hover" onClick={onClick}>
      <div className="flex items-start gap-4">
        <div className={cn('w-12 h-12 rounded-xl flex items-center justify-center', iconColor)}>
          <Icon className="h-6 w-6" />
        </div>
        <div>
          <h3 className="font-semibold text-slate-900 dark:text-white">{title}</h3>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">{description}</p>
        </div>
      </div>
    </Card>
  );
}

function PlanTopicCard({ topic, index }: { topic: PlannedTopicResponse; index: number }) {
  const statusColors = {
    completed: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300',
    in_progress: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
    pending: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    skipped: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
  };

  const statusIcons = {
    completed: CheckCircle,
    in_progress: PlayCircle,
    pending: Clock,
    skipped: Settings,
  };

  return (
    <Card>
      <div className="flex items-center gap-4">
        <div className="flex-shrink-0 w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400 font-medium">
          {index + 1}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <h3 className="font-medium text-slate-900 dark:text-white truncate">{topic.topic_name}</h3>
            <Badge variant={topic.status === 'completed' ? 'success' : topic.status === 'in_progress' ? 'primary' : 'default'}>
              {topic.status.replace('_', ' ')}
            </Badge>
          </div>
          <div className="flex items-center gap-4 text-sm text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> {topic.estimated_minutes} min</span>
            <Progress value={topic.current_mastery * 100} max={100} size="sm" className="w-32" variant="primary" />
            <span className={calculateMasteryColor(topic.current_mastery)}>{Math.round(topic.current_mastery * 100)}%</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {topic.status === 'pending' && (
            <Button size="sm" variant="outline">Start</Button>
          )}
          {topic.status === 'in_progress' && (
            <Button size="sm">Continue</Button>
          )}
        </div>
      </div>
    </Card>
  );
}

function DocumentCard({ document, onDelete, onViewTopics }: { document: DocumentStatusResponse; onDelete: () => void; onViewTopics: (doc: DocumentStatusResponse) => void }) {
  const statusColors = {
    completed: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300',
    processing: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
    pending: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    failed: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300',
  };

  const statusIcons = {
    completed: CheckCircle,
    processing: RefreshCw,
    pending: Clock,
    failed: Settings,
  };

  return (
    <Card>
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-4 flex-1 min-w-0">
          <FileText className="h-10 w-10 text-primary-600 dark:text-primary-400" />
          <div className="min-w-0">
            <p className="font-medium text-slate-900 dark:text-white truncate">{document.filename}</p>
            <div className="flex items-center gap-3 text-sm text-slate-500 dark:text-slate-400 mt-1">
              <Badge variant={document.status === 'completed' ? 'success' : document.status === 'processing' ? 'primary' : document.status === 'failed' ? 'danger' : 'default'}>
                {document.status}
              </Badge>
              {document.num_pages > 0 && <span>{document.num_pages} pages</span>}
              <span>{document.num_chunks} chunks</span>
              <span>{document.topics_extracted} topics</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {document.status === 'completed' && (
            <Button variant="ghost" size="sm" onClick={() => onViewTopics(document)}>
              View Topics
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={() => { if (confirm('Delete this document?')) documentsApi.delete(document.id).then(onDelete); }}>
            <Settings className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </Card>
  );
}

function EmptyState({ icon: Icon, title, description, actionLabel, onAction }: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  actionLabel: string;
  onAction: () => void;
}) {
  return (
    <Card className="text-center py-16">
      <div className="w-20 h-20 mx-auto rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mb-6">
        <Icon className="h-10 w-10 text-slate-400" />
      </div>
      <h3 className="text-xl font-semibold text-slate-900 dark:text-white mb-2">{title}</h3>
      <p className="text-slate-600 dark:text-slate-400 mb-6 max-w-md mx-auto">{description}</p>
      <Button onClick={onAction} className="gap-2">
        <Upload className="h-4 w-4" />
        {actionLabel}
      </Button>
    </Card>
  );
}
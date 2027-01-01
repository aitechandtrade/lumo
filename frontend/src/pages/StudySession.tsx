import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { 
  BookOpen, PlayCircle, PauseCircle, RotateCw, Lightbulb, 
  Brain, Target, Zap, ChevronLeft, ChevronRight, 
  CheckCircle, XCircle, HelpCircle, Volume2, VolumeX,
  Flag, Heart, Share2, Copy, FlaskConical, Clock
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Progress } from '../components/ui/Progress';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { questionsApi, studyPlansApi } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { cn, formatDuration, getModalityIcon, getModalityColor, getDifficultyColor, getBloomIcon, getMasteryLabel } from '../lib/utils';
import toast from 'react-hot-toast';
import type { QuestionResponse, PlannedTopicResponse, QuestionAttemptResponse, StudyPlanResponse } from '../types';

export function StudySession() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const planId = searchParams.get('plan');

  const [plan, setPlan] = useState<StudyPlanResponse | null>(null);
  const [currentTopic, setCurrentTopic] = useState<PlannedTopicResponse | null>(null);
  const [currentResource, setCurrentResource] = useState<number>(0);
  const [currentQuestion, setCurrentQuestion] = useState<QuestionResponse | null>(null);
  const [questionHistory, setQuestionHistory] = useState<QuestionResponse[]>([]);
  const [userAnswer, setUserAnswer] = useState('');
  const [showExplanation, setShowExplanation] = useState(false);
  const [lastAttempt, setLastAttempt] = useState<QuestionAttemptResponse | null>(null);
  const [isAnswering, setIsAnswering] = useState(false);
  const [isGeneratingQuestion, setIsGeneratingQuestion] = useState(false);
  const [sessionStartTime] = useState(Date.now());
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const [showDifficultyModal, setShowDifficultyModal] = useState(false);
  const [showCompleteModal, setShowCompleteModal] = useState(false);
  const [sessionStats, setSessionStats] = useState({
    questionsAnswered: 0,
    correctCount: 0,
    totalTime: 0,
  });

  // Load plan and find current topic
  useEffect(() => {
    if (planId) {
      loadPlan();
    } else {
      studyPlansApi.list().then(res => {
        if (res.data.length > 0) loadPlan(res.data[0].id);
      }).catch(() => {});
    }
  }, [planId]);

  const loadPlan = async (id?: string) => {
    const targetId = id || planId;
    if (!targetId) return;
    try {
      const res = await studyPlansApi.get(targetId);
      setPlan(res.data);
      
      // Find current topic (first pending or in_progress)
      const topic = res.data.planned_topics.find(
        t => t.status === 'pending' || t.status === 'in_progress'
      );
      if (topic) {
        setCurrentTopic(topic);
        // Mark as in_progress
        await studyPlansApi.updateTopic(targetId, topic.id, { status: 'in_progress' });
        // Generate first question (pass topic explicitly to avoid stale state)
        await generateNextQuestion(topic);
      } else {
        // All topics completed
        setShowCompleteModal(true);
      }
    } catch (error) {
      toast.error('Failed to load study plan');
      navigate('/dashboard');
    }
  };

  const generateNextQuestion = async (topicOverride?: PlannedTopicResponse) => {
    const target = topicOverride || currentTopic;
    if (!target) return;
    setIsGeneratingQuestion(true);
    try {
      const res = await questionsApi.generate({
        topic_id: target.topic_id,
        num_questions: 1,
        difficulty: undefined,
        bloom_level: undefined,
        question_types: ['multiple_choice'],
      });
      if (res.data.length > 0) {
        const newQuestion = res.data[0];
        setCurrentQuestion(newQuestion);
        setQuestionHistory(prev => [...prev, newQuestion]);
        setUserAnswer('');
        setShowExplanation(false);
        setLastAttempt(null);
      }
    } catch (error) {
      toast.error('Failed to generate question');
    } finally {
      setIsGeneratingQuestion(false);
    }
  };

  const handleSubmitAnswer = async () => {
    if (!currentQuestion || !userAnswer.trim() || isAnswering) return;
    setIsAnswering(true);
    const startTime = Date.now();
    try {
      const res = await questionsApi.answer(currentQuestion.id, {
        question_id: currentQuestion.id,
        user_answer: userAnswer,
        time_taken_seconds: Math.floor((Date.now() - startTime) / 1000),
        confidence_rating: 3,
      });
      setLastAttempt(res.data);
      setShowExplanation(true);
      
      // Update stats
      setSessionStats(prev => ({
        questionsAnswered: prev.questionsAnswered + 1,
        correctCount: prev.correctCount + (res.data.is_correct ? 1 : 0),
        totalTime: prev.totalTime + Math.floor((Date.now() - startTime) / 1000),
      }));

      // Update topic mastery
      if (currentTopic) {
        const newMastery = Math.max(0, Math.min(1, currentTopic.current_mastery + res.data.mastery_change));
        setCurrentTopic(prev => prev ? {
          ...prev,
          current_mastery: newMastery,
        } : null);

        // If topic is mastered, mark it completed and advance to the next one
        if (newMastery >= currentTopic.mastery_target && plan) {
          try {
            await studyPlansApi.updateTopic(plan.id, currentTopic.id, {
              status: 'completed',
              current_mastery: newMastery,
            });
            toast.success(`Topic mastered: ${currentTopic.topic_name} 🎉`);
            const nextTopic = plan.planned_topics.find(
              t => (t.status === 'pending' || t.status === 'in_progress') && t.id !== currentTopic.id
            );
            if (nextTopic) {
              setCurrentTopic(nextTopic);
              await studyPlansApi.updateTopic(plan.id, nextTopic.id, { status: 'in_progress' });
              await generateNextQuestion(nextTopic);
            } else {
              setShowCompleteModal(true);
            }
          } catch {
            // Non-fatal: mastery already applied locally
          }
        }
      }

    } catch (error: any) {
      toast.error(error.message || 'Failed to submit answer');
    } finally {
      setIsAnswering(false);
    }
  };

  const handleNextQuestion = () => {
    // Check if we should adapt difficulty
    if (lastAttempt?.adaptation_suggestion) {
      setShowDifficultyModal(true);
    } else {
      generateNextQuestion();
    }
  };

  const handleDifficultyAdapt = (action: 'harder' | 'easier' | 'same') => {
    setShowDifficultyModal(false);
    // In a real implementation, this would regenerate with adjusted difficulty
    generateNextQuestion();
  };

  const handleResourceChange = (index: number) => {
    setCurrentResource(index);
  };

  const sessionDuration = Math.floor((now - sessionStartTime) / 1000 / 60);

  if (!plan) {
    return (
      <div className="max-w-lg mx-auto py-20 px-4 text-center">
        <Card className="space-y-4 p-8">
          <BookOpen className="h-12 w-12 mx-auto text-primary-500" />
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">No Study Plan Yet</h2>
          <p className="text-slate-600 dark:text-slate-400">
            Upload your syllabus to get a personalized study plan and adaptive questions.
          </p>
          <Button onClick={() => navigate('/dashboard')}>Go to Dashboard</Button>
        </Card>
      </div>
    );
  }

  if (!currentTopic) {
    return (
      <div className="flex flex-col">
        <main className="flex-1 p-4 lg:p-6">
          <div className="flex items-center justify-center min-h-[60vh]">
            <Card className="text-center p-8 space-y-4">
              <CheckCircle className="h-16 w-16 mx-auto text-green-500" />
              <h2 className="text-xl font-semibold text-slate-900 dark:text-white">All Topics Mastered!</h2>
              <p className="text-slate-600 dark:text-slate-400">
                You've completed {plan.planned_topics.length} topics with {sessionStats.correctCount} correct answers.
              </p>
            </Card>
          </div>
        </main>
        <Modal
          isOpen={showCompleteModal}
          onClose={() => navigate('/dashboard')}
          title="Session Complete! 🎉"
          description="You've mastered all topics in this study plan"
          size="md"
        >
          <div className="space-y-4 text-center">
            <div className="grid grid-cols-3 gap-4 text-center">
              <StatMini label="Topics" value={plan.planned_topics.length} />
              <StatMini label="Questions" value={sessionStats.questionsAnswered} />
              <StatMini label="Accuracy" value={`${Math.round((sessionStats.correctCount / Math.max(1, sessionStats.questionsAnswered)) * 100)}%`} />
            </div>
            <div className="flex gap-3 justify-center">
              <Button variant="outline" onClick={() => navigate('/dashboard')}>
                Back to Dashboard
              </Button>
            </div>
          </div>
        </Modal>
      </div>
    );
  }

  const currentResourceData = currentTopic.resources[currentResource] || currentTopic.resources[0];
  const progress = currentTopic.current_mastery * 100;

  return (
    <div className="flex flex-col">
      {/* Session Header */}
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl sticky top-0 z-20">
        <div className="mx-auto max-w-7xl px-4 py-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Button variant="ghost" size="sm" onClick={() => navigate('/dashboard')}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <div>
                <p className="text-sm text-slate-500 dark:text-slate-400">{plan.name}</p>
                <h1 className="font-semibold text-slate-900 dark:text-white">{currentTopic.topic_name}</h1>
              </div>
            </div>

            <div className="flex items-center gap-4">
              {/* Mastery Progress */}
              <div className="hidden md:block w-48">
                <Progress 
                  value={progress} 
                  max={100} 
                  size="sm" 
                  variant="primary" 
                  className="h-2"
                />
                <p className="text-xs text-slate-500 dark:text-slate-400 text-right mt-1">
                  {Math.round(progress)}% mastery
                </p>
              </div>

              {/* Session Timer */}
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800">
                <Clock className="h-4 w-4 text-slate-500" />
                <span className="font-mono text-sm text-slate-700 dark:text-slate-300">
                  {Math.floor(sessionDuration / 60)}:{String(sessionDuration % 60).padStart(2, '0')}
                </span>
              </div>

              {/* Stats */}
              <div className="flex items-center gap-4 text-sm">
                <span className="text-green-600 dark:text-green-400 font-medium">
                  {sessionStats.correctCount}/{sessionStats.questionsAnswered}
                </span>
                <span className="text-slate-400">•</span>
                <span className="text-slate-600 dark:text-slate-400">
                  {sessionStats.totalTime}s
                </span>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 p-4 lg:p-6">
        <div className="mx-auto max-w-5xl grid lg:grid-cols-12 gap-6">
          {/* Left Panel - Resources */}
          <aside className="lg:col-span-5 space-y-6">
            {/* Resource Tabs */}
            <Card>
              <div className="border-b border-slate-200 dark:border-slate-800">
                <nav className="flex -mb-px" aria-label="Resources">
                  {currentTopic.resources.map((resource, index) => (
                    <button
                      key={resource.type}
                      onClick={() => handleResourceChange(index)}
                      className={cn(
                        'flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-all',
                        currentResource === index
                          ? 'border-primary-500 text-primary-600 dark:text-primary-400'
                          : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                      )}
                    >
                      <ResourceIcon type={resource.type} className="h-4 w-4" />
                      <span className="hidden sm:inline">{resource.title}</span>
                    </button>
                  ))}
                </nav>
              </div>
              
              <div className="p-4">
                <ResourceContent resource={currentResourceData} />
              </div>
            </Card>

            {/* Topic Progress */}
            <Card>
              <div className="p-4">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-semibold text-slate-900 dark:text-white">Topic Progress</h3>
                  <Badge variant="primary" className="gap-1">
                    {getMasteryLabel(currentTopic.current_mastery)}
                  </Badge>
                </div>
                <Progress value={progress} max={100} size="md" variant="primary" showLabel label="Mastery" />
                <div className="mt-4 grid grid-cols-3 gap-4 text-center">
                  <StatMini label="Target" value={`${Math.round(currentTopic.mastery_target * 100)}%`} />
                  <StatMini label="Session Qs" value={sessionStats.questionsAnswered} />
                  <StatMini label="Accuracy" value={sessionStats.questionsAnswered > 0 ? `${Math.round((sessionStats.correctCount / sessionStats.questionsAnswered) * 100)}%` : 'N/A'} />
                </div>
              </div>
            </Card>
          </aside>

          {/* Right Panel - Questions */}
          <section className="lg:col-span-7 space-y-6">
            {/* Current Question */}
            <AnimatePresence mode="wait">
              {currentQuestion && (
                <motion.div
                  key={currentQuestion.id}
                  initial={{ opacity: 0, y: 20, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -20, scale: 0.98 }}
                  transition={{ duration: 0.3 }}
                >
                  <QuestionCard
                    question={currentQuestion}
                    userAnswer={userAnswer}
                    onAnswerChange={setUserAnswer}
                    showExplanation={showExplanation}
                    lastAttempt={lastAttempt}
                    isSubmitting={isAnswering}
                    onSubmit={handleSubmitAnswer}
                    onNext={handleNextQuestion}
                    canSubmit={userAnswer.trim().length > 0}
                  />
                </motion.div>
              )}
              {!currentQuestion && !isGeneratingQuestion && (
                <motion.div
                  key="empty"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="text-center py-20"
                >
                  <Card>
                    <div className="space-y-4">
                      <RotateCw className="h-12 w-12 mx-auto text-primary-500 animate-spin" />
                      <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                        {isGeneratingQuestion ? 'Generating your next question...' : 'No questions available'}
                      </h3>
                      <p className="text-slate-600 dark:text-slate-400">
                        {isGeneratingQuestion ? 'Your Study Twin is crafting a personalized question' : 'Try generating a practice exam instead'}
                      </p>
                      {!isGeneratingQuestion && (
                        <Button onClick={() => navigate(`/exams?plan=${plan?.id || planId}`)} className="gap-2">
                          <FlaskConical className="h-4 w-4" />
                          Generate Practice Exam
                        </Button>
                      )}
                    </div>
                  </Card>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Question History */}
            {questionHistory.length > 1 && (
              <Card>
                <div className="p-4 border-b border-slate-200 dark:border-slate-800">
                  <h3 className="font-semibold text-slate-900 dark:text-white">This Session</h3>
                </div>
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {questionHistory.slice(0, -1).map((q, i) => (
                    <HistoryItem key={q.id} question={q} index={i} />
                  ))}
                </div>
              </Card>
            )}
          </section>
        </div>
      </main>

      {/* Difficulty Adaptation Modal */}
      <Modal
        isOpen={showDifficultyModal}
        onClose={() => setShowDifficultyModal(false)}
        title="Adapt Difficulty?"
        description="Your Study Twin suggests adjusting the next question based on your performance"
        size="sm"
      >
        <div className="space-y-3">
          <p className="text-slate-600 dark:text-slate-400">
            {lastAttempt?.adaptation_suggestion === 'increase_bloom_level' && 'You\'re doing great! Ready for a deeper challenge?'}
            {lastAttempt?.adaptation_suggestion === 'decrease_bloom_level' && 'Let\'s reinforce the fundamentals before moving deeper.'}
            {lastAttempt?.adaptation_suggestion === 'change_modality' && 'Let\'s try a different approach that might click better.'}
          </p>
          <div className="grid grid-cols-3 gap-2">
            <Button variant="outline" onClick={() => handleDifficultyAdapt('easier')} className="gap-1">
              <RotateCw className="h-4 w-4 -rotate-90" />
              Easier
            </Button>
            <Button variant="primary" onClick={() => handleDifficultyAdapt('same')} className="gap-1">
              <CheckCircle className="h-4 w-4" />
              Same Level
            </Button>
            <Button variant="outline" onClick={() => handleDifficultyAdapt('harder')} className="gap-1">
              <Zap className="h-4 w-4" />
              Harder
            </Button>
          </div>
        </div>
      </Modal>

      {/* Session Complete Modal */}
      <Modal
        isOpen={showCompleteModal}
        onClose={() => navigate('/dashboard')}
        title="Session Complete! 🎉"
        description="You've mastered all topics in this study plan"
        size="md"
      >
        <div className="space-y-4 text-center">
          <CheckCircle className="h-16 w-16 mx-auto text-green-500" />
          <h3 className="text-xl font-semibold text-slate-900 dark:text-white">All Topics Mastered!</h3>
          <p className="text-slate-600 dark:text-slate-400">
            You've completed {plan.planned_topics.length} topics with {sessionStats.correctCount} correct answers.
          </p>
          <div className="grid grid-cols-3 gap-4 text-center">
            <StatMini label="Topics" value={plan.planned_topics.length} />
            <StatMini label="Questions" value={sessionStats.questionsAnswered} />
            <StatMini label="Accuracy" value={`${Math.round((sessionStats.correctCount / Math.max(1, sessionStats.questionsAnswered)) * 100)}%`} />
          </div>
          <div className="flex gap-3 justify-center">
            <Button variant="outline" onClick={() => navigate('/dashboard')}>
              Back to Dashboard
            </Button>
            <Button onClick={() => navigate(`/exams?plan=${plan?.id || planId}`)} className="gap-2">
              <FlaskConical className="h-4 w-4" />
              Practice Exam
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

// Helper Components
function ResourceIcon({ type, className }: { type: string; className?: string }) {
  const icons: Record<string, React.ComponentType<{ className?: string }>> = {
    reading: BookOpen,
    video: PlayCircle,
    diagram: Brain,
    interactive: Zap,
    summary: Target,
    flashcards: Lightbulb,
  };
  const Icon = icons[type] || BookOpen;
  return <Icon className={className} />;
}

function ResourceContent({ resource }: { resource: any }) {
  if (!resource) return <div className="text-center py-8 text-slate-500">No resource available</div>;

  const modalityColor = getModalityColor(resource.modality);
  const modalityIcon = getModalityIcon(resource.modality);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <span className={cn('px-3 py-1 rounded-full text-xs font-medium', modalityColor)}>
          {modalityIcon} {resource.modality.charAt(0).toUpperCase() + resource.modality.slice(1)}
        </span>
        <span className="text-sm text-slate-500 dark:text-slate-400">{formatDuration(resource.duration_minutes)}</span>
      </div>

      <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{resource.title}</h3>
      
      <div className="prose prose-slate dark:prose-invert max-w-none">
        {resource.content.split('\n').map((paragraph: string, i: number) => (
          <p key={i} className="mb-4 text-slate-700 dark:text-slate-300 leading-relaxed">
            {paragraph}
          </p>
        ))}
      </div>

      {resource.url && (
        <Button variant="outline" className="w-full gap-2" onClick={() => window.open(resource.url!, '_blank')}>
          <PlayCircle className="h-4 w-4" />
          Open Resource
        </Button>
      )}
    </div>
  );
}

function QuestionCard({ 
  question, 
  userAnswer, 
  onAnswerChange, 
  showExplanation, 
  lastAttempt, 
  isSubmitting, 
  onSubmit, 
  onNext,
  canSubmit 
}: {
  question: QuestionResponse;
  userAnswer: string;
  onAnswerChange: (value: string) => void;
  showExplanation: boolean;
  lastAttempt: any;
  isSubmitting: boolean;
  onSubmit: () => void;
  onNext: () => void;
  canSubmit: boolean;
}) {
  const difficultyColor = getDifficultyColor(question.difficulty);
  const bloomIcon = getBloomIcon(question.bloom_level);

  return (
    <Card>
      {/* Question Header */}
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className={cn('px-2 py-1 rounded-full text-xs font-medium', difficultyColor)}>
            Level {question.difficulty}
          </span>
          <span className="flex items-center gap-1 text-sm text-slate-500 dark:text-slate-400">
            {bloomIcon} {question.bloom_level.charAt(0).toUpperCase() + question.bloom_level.slice(1)}
          </span>
        </div>
        <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
          ~{Math.ceil(question.time_estimate_seconds / 60)} min
        </span>
      </div>

      {/* Question Stem */}
      <div className="p-6">
        <p className="text-lg text-slate-900 dark:text-white mb-6 leading-relaxed">{question.stem}</p>

        {/* Answer Input */}
        <AnimatePresence mode="wait">
          {!showExplanation && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              {question.type === 'multiple_choice' && question.options.length > 0 ? (
                <div className="space-y-3" role="radiogroup" aria-label="Answer options">
                  {question.options.map((option, i) => (
                    <label
                      key={i}
                      className={cn(
                        'flex items-center gap-3 p-4 rounded-xl border-2 cursor-pointer transition-all',
                        userAnswer === option
                          ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20'
                          : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                      )}
                    >
                      <input
                        type="radio"
                        name="answer"
                        value={option}
                        checked={userAnswer === option}
                        onChange={() => onAnswerChange(option)}
                        className="w-5 h-5 text-primary-600 border-slate-300 focus:ring-2 focus:ring-primary-500"
                      />
                      <span className="flex-1 text-slate-900 dark:text-white">{option}</span>
                    </label>
                  ))}
                </div>
              ) : (
                <textarea
                  value={userAnswer}
                  onChange={(e) => onAnswerChange(e.target.value)}
                  placeholder="Type your answer here..."
                  className="w-full min-h-[120px] p-4 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 focus:outline-none resize-y"
                  rows={4}
                />
              )}

              <Button onClick={onSubmit} disabled={!canSubmit || isSubmitting} loading={isSubmitting} className="w-full mt-4 gap-2" size="lg">
                <CheckCircle className="h-5 w-5" />
                Submit Answer
              </Button>
            </motion.div>
          )}

          {/* Explanation */}
          {showExplanation && lastAttempt && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-4"
            >
              <div className={cn(
                'p-4 rounded-xl border',
                lastAttempt.is_correct 
                  ? 'bg-green-50 border-green-200 dark:bg-green-900/20 dark:border-green-800'
                  : 'bg-red-50 border-red-200 dark:bg-red-900/20 dark:border-red-800'
              )}>
                <div className="flex items-center gap-3">
                  {lastAttempt.is_correct ? (
                    <CheckCircle className="h-6 w-6 text-green-500" />
                  ) : (
                    <XCircle className="h-6 w-6 text-red-500" />
                  )}
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {lastAttempt.is_correct ? 'Correct!' : 'Not quite right'}
                    </p>
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      {lastAttempt.is_correct ? 'Great job! ' : ''}The correct answer: <strong>{lastAttempt.correct_answer}</strong>
                    </p>
                  </div>
                </div>
              </div>

              <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700">
                <h4 className="font-medium text-slate-900 dark:text-white mb-2 flex items-center gap-2">
                  <Lightbulb className="h-4 w-4 text-yellow-500" />
                  Personalized Explanation
                </h4>
                <p className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                  {lastAttempt.personalized_explanation}
                </p>
              </div>

              <div className="flex gap-3">
                <Button variant="outline" onClick={onNext} className="flex-1 gap-2">
                  <ChevronRight className="h-4 w-4" />
                  Next Question
                </Button>
                <Button variant="ghost" size="sm">
                  <Flag className="h-4 w-4" />
                  Review Later
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Card>
  );
}

function HistoryItem({ question, index }: { question: QuestionResponse; index: number }) {
  return (
    <div className="p-4 hover:bg-slate-50 dark:hover:bg-slate-800/50">
      <div className="flex items-start gap-3">
        <span className="flex-shrink-0 w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-sm font-medium text-slate-500">
          {index + 1}
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{question.stem}</p>
          <div className="flex items-center gap-3 mt-1 text-xs text-slate-500 dark:text-slate-400">
            <span className={cn('px-1.5 py-0.5 rounded text-[10px] font-medium', getDifficultyColor(question.difficulty))}>
              L{question.difficulty}
            </span>
            <span>{getBloomIcon(question.bloom_level)} {question.bloom_level}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatMini({ label, value }: { label: string; value: string | number }) {
  return (
    <div>
      <p className="text-2xl font-bold text-slate-900 dark:text-white">{value}</p>
      <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
    </div>
  );
}

import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { 
  FlaskConical, PlayCircle, Clock, CheckCircle, XCircle, 
  ChevronLeft, ChevronRight, RotateCw, Flag, AlertCircle,
  TrendingUp, Target, Download, Share2, RefreshCw
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Progress } from '../components/ui/Progress';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { questionsApi, studyPlansApi } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { cn, formatDuration, getDifficultyColor, getBloomIcon, getMasteryLabel } from '../lib/utils';
import toast from 'react-hot-toast';
import type { StudyPlanResponse, ExamResponse, ExamQuestionResponse, ExamResultResponse, PlannedTopicResponse } from '../types';

export function ExamsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const planId = searchParams.get('plan');

  const [plan, setPlan] = useState<StudyPlanResponse | null>(null);
  const [exam, setExam] = useState<ExamResponse | null>(null);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [timeSpent, setTimeSpent] = useState<Record<string, number>>({});
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [results, setResults] = useState<ExamResultResponse | null>(null);
  const [questionStartTime, setQuestionStartTime] = useState(Date.now());
  const [timeRemaining, setTimeRemaining] = useState(0);
  const [showRetakeModal, setShowRetakeModal] = useState(false);
  const [retakeQuestions, setRetakeQuestions] = useState<ExamQuestionResponse[]>([]);

  // Load plan (or fall back to the user's latest plan)
  useEffect(() => {
    if (planId) {
      loadPlan();
    } else {
      studyPlansApi.list().then(res => {
        if (res.data.length > 0) setPlan(res.data[0]);
      }).catch(() => {});
    }
  }, [planId]);

  const loadPlan = async () => {
    try {
      const res = await studyPlansApi.get(planId!);
      setPlan(res.data);
    } catch (error) {
      toast.error('Failed to load study plan');
      navigate('/dashboard');
    }
  };

  // Timer effect: count down each second
  useEffect(() => {
    if (!exam || showResults) return;
    const interval = setInterval(() => {
      setTimeRemaining(prev => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [exam, showResults]);

  // Auto-submit once the countdown reaches zero
  useEffect(() => {
    if (!exam || showResults || timeRemaining > 0) return;
    void handleSubmitExam();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeRemaining, exam, showResults]);

  const handleGenerateExam = async () => {
    if (!plan) return;
    setIsGenerating(true);
    try {
      const topicIds = plan.planned_topics.map(t => t.topic_id);
      const res = await questionsApi.generateExam({
        study_plan_id: planId || plan.id,
        duration_minutes: 30,
        topic_ids: topicIds,
        difficulty_mix: { 1: 0.1, 2: 0.2, 3: 0.4, 4: 0.2, 5: 0.1 },
      });
      setExam(res.data);
      setCurrentQuestionIndex(0);
      setAnswers({});
      setTimeSpent({});
      setQuestionStartTime(Date.now());
      setTimeRemaining(res.data.total_duration_minutes * 60);
      setShowResults(false);
      setResults(null);
    } catch (error: any) {
      toast.error(error.message || 'Failed to generate exam');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleAnswerChange = (questionId: string, answer: string) => {
    setAnswers(prev => ({ ...prev, [questionId]: answer }));
  };

  const handleNextQuestion = () => {
    // Record time spent on current question
    const currentQuestion = exam?.questions[currentQuestionIndex];
    if (currentQuestion) {
      setTimeSpent(prev => ({
        ...prev,
        [currentQuestion.question_id]: Math.floor((Date.now() - questionStartTime) / 1000),
      }));
    }
    setCurrentQuestionIndex(prev => Math.min(prev + 1, (exam?.questions.length || 1) - 1));
    setQuestionStartTime(Date.now());
  };

  const handlePrevQuestion = () => {
    const currentQuestion = exam?.questions[currentQuestionIndex];
    if (currentQuestion) {
      setTimeSpent(prev => ({
        ...prev,
        [currentQuestion.question_id]: Math.floor((Date.now() - questionStartTime) / 1000),
      }));
    }
    setCurrentQuestionIndex(prev => Math.max(prev - 1, 0));
    setQuestionStartTime(Date.now());
  };

  const handleSubmitExam = async () => {
    if (!exam) return;
    setIsSubmitting(true);
    
    // Record time for current question
    const currentQuestion = exam.questions[currentQuestionIndex];
    if (currentQuestion) {
      setTimeSpent(prev => ({
        ...prev,
        [currentQuestion.question_id]: Math.floor((Date.now() - questionStartTime) / 1000),
      }));
    }

    try {
      const res = await questionsApi.submitExam({
        exam_id: exam.id,
        answers,
        time_taken_seconds: timeSpent,
      });
      setResults(res.data);
      setShowResults(true);
      
      // If there are retake questions, store them
      if (res.data.retake_questions.length > 0) {
        setRetakeQuestions(res.data.retake_questions);
      }
    } catch (error: any) {
      toast.error(error.message || 'Failed to submit exam');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRetake = async () => {
    setShowRetakeModal(false);
    setShowResults(false);
    // Create a mini-exam with retake questions
    // For simplicity, we'll just show them in a modal
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${String(secs).padStart(2, '0')}`;
  };

  if (!plan) {
    return (
      <div className="max-w-lg mx-auto py-20 px-4 text-center">
        <Card className="space-y-4 p-8">
          <FlaskConical className="h-12 w-12 mx-auto text-primary-500" />
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">No Study Plan Yet</h2>
          <p className="text-slate-600 dark:text-slate-400">
            Upload a syllabus and generate a study plan to unlock your personalized practice exam.
          </p>
          <Button onClick={() => navigate('/dashboard')}>Go to Dashboard</Button>
        </Card>
      </div>
    );
  }

  const currentQuestion = exam?.questions[currentQuestionIndex];
  const bloomLabel = (() => {
    const raw = currentQuestion?.bloom_level || 'apply';
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  })();
  const answeredCount = Object.keys(answers).length;
  const totalQuestions = exam?.questions.length || 0;
  const progress = totalQuestions > 0 ? (answeredCount / totalQuestions) * 100 : 0;

  return (
    <div className="flex flex-col">
      {/* Header */}
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl sticky top-0 z-20">
        <div className="mx-auto max-w-4xl px-4 py-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Button variant="ghost" size="sm" onClick={() => navigate('/dashboard')}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <div>
                <p className="text-sm text-slate-500 dark:text-slate-400">{plan.name}</p>
                <h1 className="font-semibold text-slate-900 dark:text-white">Practice Exam</h1>
              </div>
            </div>

            <div className="flex items-center gap-4">
              {/* Timer */}
              <div className={cn(
                'flex items-center gap-2 px-4 py-2 rounded-xl font-mono text-lg',
                timeRemaining < 300 ? 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-400 animate-pulse' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
              )}>
                <Clock className="h-5 w-5" />
                {formatTime(timeRemaining)}
              </div>

              {/* Progress */}
              <div className="hidden md:block w-48">
                <Progress value={progress} max={100} size="sm" variant="primary" className="h-2" />
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 p-4 lg:p-6">
        <div className="mx-auto max-w-3xl space-y-6">
          {/* Exam Setup / Generation */}
          {!exam && !showResults && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-center py-12"
            >
              <Card className="max-w-xl mx-auto">
                <div className="p-8 space-y-6">
                  <div className="w-20 h-20 mx-auto rounded-2xl bg-gradient-to-br from-primary-600 to-accent-600 flex items-center justify-center">
                    <FlaskConical className="h-10 w-10 text-white" />
                  </div>
                  <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Generate Practice Exam</h2>
                  <p className="text-slate-600 dark:text-slate-400">
                    Create a timed practice exam from your study plan topics. 
                    Questions adapt to your learning style with personalized explanations.
                  </p>
                  
                  <div className="space-y-4 text-left">
                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                      <p className="font-medium text-slate-900 dark:text-white">Exam Configuration</p>
                      <div className="grid grid-cols-2 gap-4 mt-3 text-sm">
                        <div><span className="text-slate-500">Duration:</span> <span className="font-medium">30 minutes</span></div>
                        <div><span className="text-slate-500">Questions:</span> <span className="font-medium">~10</span></div>
                        <div><span className="text-slate-500">Topics:</span> <span className="font-medium">{plan.planned_topics.length}</span></div>
                        <div><span className="text-slate-500">Difficulty:</span> <span className="font-medium">Mixed</span></div>
                      </div>
                    </div>
                  </div>

                  <Button onClick={handleGenerateExam} loading={isGenerating} size="xl" className="w-full gap-2">
                    <PlayCircle className="h-5 w-5" />
                    Start Exam
                  </Button>
                </div>
              </Card>
            </motion.div>
          )}

          {/* Exam in Progress */}
          {exam && !showResults && currentQuestion && (
            <AnimatePresence mode="wait">
              <motion.div
                key={currentQuestion.question_id}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.2 }}
              >
                {/* Question Navigation */}
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                      Question {currentQuestionIndex + 1} of {totalQuestions}
                    </span>
                    <Badge variant="primary" className="gap-1">
                      {getBloomIcon(currentQuestion?.bloom_level || 'apply')} {bloomLabel}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" onClick={handlePrevQuestion} disabled={currentQuestionIndex === 0}>
                      <ChevronLeft className="h-4 w-4" /> Previous
                    </Button>
                    <Button variant="outline" size="sm" onClick={handleNextQuestion} disabled={currentQuestionIndex === totalQuestions - 1}>
                      Next <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

                {/* Question Card */}
                <Card>
                  <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className={cn('px-2 py-1 rounded-full text-xs font-medium', getDifficultyColor(currentQuestion?.difficulty || 3))}>
                        Level {currentQuestion?.difficulty || 3}
                      </span>
                      <span className="flex items-center gap-1 text-sm text-slate-500 dark:text-slate-400">
                        {getBloomIcon(currentQuestion?.bloom_level || 'apply')} {bloomLabel}
                      </span>
                      <span className="px-2 py-0.5 rounded text-xs text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800">
                        Topic: {currentQuestion.topic_name}
                      </span>
                    </div>
                    <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                      ~{Math.ceil(currentQuestion.time_estimate_seconds / 60)} min
                    </span>
                  </div>

                  <div className="p-6">
                    <p className="text-lg text-slate-900 dark:text-white mb-6 leading-relaxed">{currentQuestion.stem}</p>

                    {currentQuestion.type === 'multiple_choice' && currentQuestion.options.length > 0 ? (
                      <div className="space-y-3" role="radiogroup">
                        {currentQuestion.options.map((option, i) => (
                          <label
                            key={i}
                            className={cn(
                              'flex items-center gap-3 p-4 rounded-xl border-2 cursor-pointer transition-all',
                              answers[currentQuestion.question_id] === option
                                ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20'
                                : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                            )}
                          >
                            <input
                              type="radio"
                              name={`q-${currentQuestion.question_id}`}
                              value={option}
                              checked={answers[currentQuestion.question_id] === option}
                              onChange={() => handleAnswerChange(currentQuestion.question_id, option)}
                              className="w-5 h-5 text-primary-600 border-slate-300 focus:ring-2 focus:ring-primary-500"
                            />
                            <span className="flex-1 text-slate-900 dark:text-white">{option}</span>
                          </label>
                        ))}
                      </div>
                    ) : (
                      <textarea
                        value={answers[currentQuestion.question_id] || ''}
                        onChange={(e) => handleAnswerChange(currentQuestion.question_id, e.target.value)}
                        placeholder="Type your answer here..."
                        className="w-full min-h-[120px] p-4 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 focus:outline-none resize-y"
                        rows={4}
                      />
                    )}

                    <div className="flex items-center justify-between mt-6 pt-4 border-t border-slate-200 dark:border-slate-800">
                      <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                        <Flag className="h-4 w-4" />
                        Mark for review
                      </div>
                    </div>
                  </div>
                </Card>

                {/* Question Navigator */}
                <Card>
                  <div className="p-4">
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-3">Quick Navigation</p>
                    <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
                      {exam.questions.map((q, i) => (
                        <button
                          key={q.question_id}
                          onClick={() => { setCurrentQuestionIndex(i); setQuestionStartTime(Date.now()); }}
                          className={cn(
                            'w-10 h-10 rounded-xl text-sm font-medium transition-all',
                            i === currentQuestionIndex
                              ? 'bg-primary-600 text-white'
                              : answers[q.question_id]
                              ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300 hover:bg-green-200'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 hover:bg-slate-200'
                          )}
                        >
                          {i + 1}
                        </button>
                      ))}
                    </div>
                  </div>
                </Card>

                {/* Submit Button */}
                <Button 
                  onClick={handleSubmitExam} 
                  size="xl" 
                  className="w-full gap-2"
                  loading={isSubmitting}
                >
                  <CheckCircle className="h-5 w-5" />
                  Submit Exam ({answeredCount}/{totalQuestions} answered)
                </Button>
              </motion.div>
            </AnimatePresence>
          )}

          {/* Results */}
          {showResults && results && (
            <AnimatePresence>
              <motion.div
                key="results"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
              >
                {/* Score Header */}
                <Card className="border-l-4 border-green-500">
                  <div className="p-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Exam Complete!</h2>
                        <p className="text-slate-600 dark:text-slate-400 mt-1">
                          {results.correct} of {results.total_questions} correct • {Math.round(results.score * 100)}%
                        </p>
                      </div>
                      <div className="text-right">
                        <div className="text-4xl font-bold text-green-600 dark:text-green-400">
                          {Math.round(results.score * 100)}%
                        </div>
                        <Badge variant={results.score >= 0.8 ? 'success' : results.score >= 0.6 ? 'primary' : 'warning'} className="mt-2">
                          {getMasteryLabel(results.score)}
                        </Badge>
                      </div>
                    </div>
                  </div>
                </Card>

                {/* Topic Breakdown */}
                <Card>
                  <div className="p-4 border-b border-slate-200 dark:border-slate-800">
                    <h3 className="font-semibold text-slate-900 dark:text-white">Topic Breakdown</h3>
                  </div>
                  <div className="divide-y divide-slate-200 dark:divide-slate-800">
                    {Object.entries(results.topic_breakdown).map(([topic, data]) => (
                      <div key={topic} className="p-4 flex items-center justify-between">
                        <div>
                          <p className="font-medium text-slate-900 dark:text-white">{topic}</p>
                          <div className="flex items-center gap-3 mt-1 text-sm">
                            <span className="text-slate-500">{data.correct}/{data.questions} correct</span>
                            <Progress value={data.score * 100} max={100} size="sm" variant={data.score >= 0.7 ? 'success' : data.score >= 0.4 ? 'warning' : 'danger'} className="w-32 h-1.5" />
                          </div>
                        </div>
                        <Badge variant={data.score >= 0.7 ? 'success' : data.score >= 0.4 ? 'warning' : 'danger'}>
                          {Math.round(data.score * 100)}%
                        </Badge>
                      </div>
                    ))}
                  </div>
                </Card>

                {/* Personalized Review */}
                {results.personalized_review.length > 0 && (
                  <Card>
                    <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                      <h3 className="font-semibold text-slate-900 dark:text-white">Personalized Review</h3>
                      <Badge variant="info">Your learning style</Badge>
                    </div>
                    <div className="divide-y divide-slate-200 dark:divide-slate-800">
                      {results.personalized_review.map((item, i) => (
                        <div key={i} className="p-4">
                          <div className="flex items-start gap-3 mb-2">
                            <XCircle className="h-5 w-5 text-red-500 flex-shrink-0 mt-0.5" />
                            <div className="flex-1">
                              <p className="font-medium text-slate-900 dark:text-white">{item.question}</p>
                              <p className="text-sm text-slate-600 dark:text-slate-400">Your answer: <span className="font-medium text-red-600">{item.your_answer}</span></p>
                              <p className="text-sm text-slate-600 dark:text-slate-400">Correct: <span className="font-medium text-green-600">{item.correct_answer}</span></p>
                            </div>
                          </div>
                          <div className="ml-8 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl">
                            <p className="text-sm text-slate-700 dark:text-slate-300">{item.explanation}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </Card>
                )}

                {/* Weak Topics & Retake */}
                {results.weak_topics.length > 0 && (
                  <Card className="border-l-4 border-orange-500">
                    <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                      <h3 className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                        <AlertCircle className="h-5 w-5 text-orange-500" />
                        Topics to Review
                      </h3>
                      {retakeQuestions.length > 0 && (
                        <Button variant="outline" size="sm" onClick={() => setShowRetakeModal(true)} className="gap-2">
                          <RotateCw className="h-4 w-4" />
                          Retake Weak Areas ({retakeQuestions.length} questions)
                        </Button>
                      )}
                    </div>
                    <div className="p-4">
                      <div className="flex flex-wrap gap-2">
                        {results.weak_topics.map(topic => (
                          <Badge key={topic} variant="warning" className="gap-1">
                            {topic}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  </Card>
                )}

                {/* Actions */}
                <div className="flex flex-wrap gap-3 justify-center">
                  <Button variant="outline" onClick={() => { setExam(null); setShowResults(false); }}>
                    <RotateCw className="h-4 w-4" /> New Exam
                  </Button>
                  <Button onClick={() => navigate('/dashboard')}>
                    <Target className="h-4 w-4" /> Back to Dashboard
                  </Button>
                  <Button variant="ghost" onClick={() => { /* Download report */ }}>
                    <Download className="h-4 w-4" /> Download Report
                  </Button>
                </div>
              </motion.div>
            </AnimatePresence>
          )}

          {/* Retake Modal */}
          <Modal
            isOpen={showRetakeModal}
            onClose={() => setShowRetakeModal(false)}
            title="Retake Weak Areas"
            description={`Practice ${retakeQuestions.length} focused questions on your weak topics`}
            size="md"
          >
            <div className="space-y-3">
              <p className="text-slate-600 dark:text-slate-400">
                This will generate a short practice session with questions targeting:
              </p>
              <div className="flex flex-wrap gap-2">
                {results?.weak_topics.map(topic => (
                  <Badge key={topic} variant="warning">{topic}</Badge>
                ))}
              </div>
              <div className="flex gap-3 justify-end pt-4">
                <Button variant="ghost" onClick={() => setShowRetakeModal(false)}>Cancel</Button>
                <Button onClick={() => { setShowRetakeModal(false); /* Start retake */ }} className="gap-2">
                  <RotateCw className="h-4 w-4" />
                  Start Retake
                </Button>
              </div>
            </div>
          </Modal>
        </div>
      </main>
    </div>
  );
}
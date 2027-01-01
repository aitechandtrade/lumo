import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, CheckCircle, Brain, Sparkles } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Progress } from '../components/ui/Progress';
import { learningStyleApi } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { cn } from '../lib/utils';
import toast from 'react-hot-toast';

const questions = [
  // VARK Questions
  {
    id: 'q1_visual_diagrams',
    category: 'VARK',
    text: 'I learn best from diagrams, charts, and visual aids',
    subtitle: 'When studying, I prefer infographics, mind maps, and visual summaries',
  },
  {
    id: 'q2_auditory_lectures',
    category: 'VARK',
    text: 'I learn best from listening to lectures or discussions',
    subtitle: 'I retain information better when I hear it explained aloud',
  },
  {
    id: 'q3_reading_textbooks',
    category: 'VARK',
    text: 'I learn best from reading textbooks and written materials',
    subtitle: 'I prefer reading over listening or watching',
  },
  {
    id: 'q4_kinesthetic_hands_on',
    category: 'VARK',
    text: 'I learn best from hands-on activities and practice',
    subtitle: 'I need to physically interact with concepts to understand them',
  },
  // Cognitive Preference Questions
  {
    id: 'q5_examples',
    category: 'Cognitive',
    text: 'I understand concepts better with concrete examples',
    subtitle: 'Abstract theory clicks when I see real-world applications',
  },
  {
    id: 'q6_analogies',
    category: 'Cognitive',
    text: 'Analogies and metaphors help me grasp new ideas',
    subtitle: 'Comparing new concepts to familiar ones accelerates my learning',
  },
  {
    id: 'q7_step_by_step',
    category: 'Cognitive',
    text: 'I prefer step-by-step instructions over big-picture overviews',
    subtitle: 'I like to build understanding sequentially, one piece at a time',
  },
  {
    id: 'q8_big_picture',
    category: 'Cognitive',
    text: 'I need to understand the "why" before the "how"',
    subtitle: 'Context and purpose help me engage with details',
  },
  {
    id: 'q9_working_memory',
    category: 'Cognitive',
    text: 'I can hold multiple concepts in mind simultaneously',
    subtitle: 'I can juggle several related ideas without getting overwhelmed',
  },
  {
    id: 'q10_attention_span',
    category: 'Cognitive',
    text: 'I can focus on studying for 30+ minutes without a break',
    subtitle: 'My attention stays sharp during extended study sessions',
  },
  {
    id: 'q11_practice_problems',
    category: 'Cognitive',
    text: 'Doing practice problems is how I learn best',
    subtitle: 'Active problem-solving beats passive review for me',
  },
  {
    id: 'q12_teaching_others',
    category: 'Cognitive',
    text: 'Explaining concepts to others helps me learn',
    subtitle: 'Teaching reinforces my own understanding',
  },
];

const scaleLabels = [
  { value: 1, label: 'Not at all like me' },
  { value: 2, label: 'Slightly like me' },
  { value: 3, label: 'Quite like me' },
  { value: 4, label: 'Very much like me' },
];

export function LearningStyleQuiz() {
  const { updateProfile } = useAuth();
  const navigate = useNavigate();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [direction, setDirection] = useState<'forward' | 'backward'>('forward');

  const currentQuestion = questions[currentIndex];
  const progress = ((currentIndex + 1) / questions.length) * 100;
  const isLastQuestion = currentIndex === questions.length - 1;
  const canGoNext = answers[currentQuestion.id] !== undefined;

  const handleAnswer = (value: number) => {
    setAnswers(prev => ({ ...prev, [currentQuestion.id]: value }));
  };

  const handleNext = () => {
    if (!canGoNext) return;
    setDirection('forward');
    if (isLastQuestion) {
      handleSubmit();
    } else {
      setCurrentIndex(prev => prev + 1);
    }
  };

  const handleBack = () => {
    setDirection('backward');
    setCurrentIndex(prev => prev - 1);
  };

  const handleSubmit = async () => {
    setIsSubmitting(true);
    try {
      const response = await learningStyleApi.assess(answers);
      updateProfile(response.data);
      toast.success('Your Study Twin is ready! 🧠');
      navigate('/dashboard');
    } catch (error: any) {
      toast.error(error.message || 'Failed to save profile');
    } finally {
      setIsSubmitting(false);
    }
  };

  const categoryColors: Record<string, string> = {
    VARK: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
    Cognitive: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300',
  };

  const categoryIcons: Record<string, React.ComponentType<{ className?: string }>> = {
    VARK: Brain,
    Cognitive: Sparkles,
  };
  const CategoryIcon = categoryIcons[currentQuestion.category];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4 lg:p-8">
      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-3xl"
      >
        {/* Header */}
        <div className="text-center mb-8">
          <div className="flex items-center justify-center gap-2 mb-4">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-primary-600 to-accent-600 flex items-center justify-center">
              <Brain className="h-7 w-7 text-white" />
            </div>
            <span className="text-2xl font-bold text-slate-900 dark:text-white">Study Twin</span>
          </div>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white mb-2">
            Discover Your Learning DNA
          </h1>
          <p className="text-slate-600 dark:text-slate-400">
            12 questions • 2 minutes • Your personalized AI tutor awaits
          </p>
        </div>

        {/* Progress */}
        <div className="mb-8">
          <div className="flex items-center justify-between text-sm mb-2">
            <span className="text-slate-600 dark:text-slate-400">
              Question {currentIndex + 1} of {questions.length}
            </span>
            <span className="font-medium text-slate-900 dark:text-white">
              {Math.round(progress)}% complete
            </span>
          </div>
          <Progress value={progress} size="md" showLabel={false} className="h-3" />
        </div>

        {/* Question Card */}
        <AnimatePresence mode="wait">
          <motion.div
            key={currentIndex}
            initial={{ opacity: 0, x: direction === 'forward' ? 30 : -30, scale: 0.98 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: direction === 'forward' ? -30 : 30, scale: 0.98 }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
            className="relative"
          >
            <Card className="overflow-hidden">
              {/* Category Badge */}
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2 mb-2">
                  <CategoryIcon className="h-4 w-4" />
                  <span className={cn('text-xs font-medium px-2 py-1 rounded-full', categoryColors[currentQuestion.category])}>
                    {currentQuestion.category}
                  </span>
                </div>
                <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
                  {currentQuestion.text}
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  {currentQuestion.subtitle}
                </p>
              </div>

              {/* Scale Options */}
              <div className="p-6 space-y-3">
                {scaleLabels.map((option) => (
                  <motion.button
                    key={option.value}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, delay: option.value * 0.05 }}
                    onClick={() => handleAnswer(option.value)}
                    className={cn(
                      'w-full relative p-4 rounded-xl border-2 transition-all duration-200 text-left group',
                      'focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2',
                      answers[currentQuestion.id] === option.value
                        ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20'
                        : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                    )}
                  >
                    <div className="flex items-center gap-4">
                      <div className={cn(
                        'w-6 h-6 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all',
                        answers[currentQuestion.id] === option.value
                          ? 'bg-primary-500 border-primary-500'
                          : 'border-slate-300 dark:border-slate-600'
                      )}>
                        {answers[currentQuestion.id] === option.value && (
                          <CheckCircle className="h-4 w-4 text-white" />
                        )}
                      </div>
                      <div className="flex-1">
                        <p className="font-medium text-slate-900 dark:text-white">
                          {option.label}
                        </p>
                      </div>
                    </div>
                    {/* Selected indicator */}
                    <AnimatePresence>
                      {answers[currentQuestion.id] === option.value && (
                        <motion.div
                          initial={{ opacity: 0, scale: 0.5 }}
                          animate={{ opacity: 1, scale: 1 }}
                          className="absolute right-4 top-1/2 -translate-y-1/2 text-primary-500"
                        >
                          <CheckCircle className="h-5 w-5" />
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.button>
                ))}
              </div>
            </Card>
          </motion.div>
        </AnimatePresence>

        {/* Navigation Buttons */}
        <div className="flex items-center justify-between mt-6">
          <Button
            variant="ghost"
            onClick={handleBack}
            disabled={currentIndex === 0}
            className="gap-2"
          >
            <ChevronLeft className="h-4 w-4" />
            Back
          </Button>

          <Button
            onClick={handleNext}
            disabled={!canGoNext || isSubmitting}
            loading={isSubmitting}
            size="lg"
            className="gap-2 flex-1 justify-center max-w-xs mx-auto"
          >
            {isLastQuestion ? 'Get My Study Twin' : 'Continue'}
            {!isLastQuestion && <ChevronRight className="h-4 w-4" />}
          </Button>
        </div>

        {/* Progress Dots */}
        <div className="flex items-center justify-center gap-1.5 mt-8">
          {questions.map((_, i) => (
            <motion.button
              key={i}
              onClick={() => setCurrentIndex(i)}
              disabled={i > currentIndex && answers[questions[i]?.id] === undefined}
              className={cn(
                'w-2.5 h-2.5 rounded-full transition-all',
                i === currentIndex
                  ? 'bg-primary-600 w-8'
                  : i < currentIndex
                  ? 'bg-green-500'
                  : 'bg-slate-300 dark:bg-slate-600'
              )}
              aria-label={`Go to question ${i + 1}`}
            />
          ))}
        </div>
      </motion.div>
    </div>
  );
}
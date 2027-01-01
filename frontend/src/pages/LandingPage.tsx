import { useNavigate } from 'react-router-dom';
import { useEffect } from 'react';
import { motion } from 'framer-motion';
import { 
  Brain, BookOpen, Zap, Target, Users, Award, 
  ArrowRight, CheckCircle, Sparkles, BarChart3
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { useAuth } from '../hooks/useAuth';

const features = [
  {
    icon: Brain,
    title: 'Your Learning DNA',
    description: '12-question cognitive assessment builds your VARK + cognitive profile. Visual, auditory, reading, or kinesthetic — we adapt to YOU.',
  },
  {
    icon: BookOpen,
    title: 'Syllabus Intelligence',
    description: 'Upload any PDF/syllabus → AI extracts topics, prerequisites, difficulty, and Bloom\'s taxonomy distribution automatically.',
  },
  {
    icon: Zap,
    title: 'Adaptive Study Plans',
    description: 'Week-by-week plans respecting prerequisites, spaced repetition, cognitive load, and YOUR modality preferences.',
  },
  {
    icon: Target,
    title: 'Personalized Practice',
    description: 'Questions generated in YOUR learning style with explanations that match how YOU think. Not generic — YOURS.',
  },
  {
    icon: BarChart3,
    title: 'Real-time Mastery Tracking',
    description: 'Topic-level mastery, streak tracking, heatmaps, and predictive analytics. Know exactly where you stand.',
  },
  {
    icon: Award,
    title: 'Exam Simulator',
    description: 'Full timed practice exams with instant personalized review. Retake weak areas only. Built for test day confidence.',
  },
];

const stats = [
  { value: '40%', label: 'Less Study Time' },
  { value: '27%', label: 'Score Improvement' },
  { value: '94%', label: 'Concept Retention' },
  { value: '2 min', label: 'Setup Time' },
];

export function LandingPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (user) {
      navigate('/dashboard', { replace: true });
    }
  }, [user, navigate]);

  if (user) {
    return null;
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white dark:from-slate-950 dark:to-slate-900">
      {/* Navigation */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-white/80 dark:bg-slate-950/80 backdrop-blur-xl border-b border-slate-200/50 dark:border-slate-800/50">
        <nav className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8" aria-label="Main">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-2">
              <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-gradient-to-br from-primary-600 to-accent-600">
                <Brain className="h-5 w-5 text-white" />
              </div>
              <span className="text-xl font-bold text-slate-900 dark:text-white">Study Twin</span>
            </div>
            <div className="flex items-center gap-4">
              <Button onClick={login} size="lg" className="gap-2">
                <Sparkles className="h-4 w-4" />
                Start Free Demo
              </Button>
            </div>
          </div>
        </nav>
      </header>

      {/* Hero Section */}
      <section className="relative pt-32 pb-20 lg:pt-48 lg:pb-32 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="text-center max-w-4xl mx-auto">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
              className="mb-8"
            >
              <span className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary-50 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300 text-sm font-medium">
                <Sparkles className="h-4 w-4" />
                Teens in AI Global Challenge 2027 Entry
              </span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.1 }}
              className="text-5xl lg:text-7xl font-bold tracking-tight text-slate-900 dark:text-white mb-6"
            >
              Your Curriculum.<br />
              <span className="bg-gradient-to-r from-primary-600 to-accent-600 bg-clip-text text-transparent">
                Your Cognitive Style.
              </span><br />
              Your Results.
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.2 }}
              className="text-xl lg:text-2xl text-slate-600 dark:text-slate-300 mb-10 max-w-3xl mx-auto"
            >
              The first AI study assistant that learns HOW you learn. Upload your syllabus, take a 2-minute quiz, 
              and get a digital twin that generates personalized study plans, explains concepts in your language, 
              and adapts in real-time — like having a personal TA who never sleeps.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.3 }}
              className="flex items-center justify-center gap-4"
            >
              <Button onClick={login} size="xl" className="gap-3 px-10 py-4">
                <Sparkles className="h-5 w-5" />
                Try Free Demo — No Account Needed
                <ArrowRight className="h-5 w-5" />
              </Button>
              <Button variant="outline" size="xl" className="px-8 py-4">
                Watch 2-min Demo
              </Button>
            </motion.div>
          </div>
        </div>

        {/* Floating Stats */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.4 }}
          className="mx-auto max-w-7xl mt-20 grid grid-cols-2 lg:grid-cols-4 gap-6"
        >
          {stats.map((stat, i) => (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.4, delay: 0.5 + i * 0.1 }}
              className="text-center p-6 rounded-2xl bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/50 dark:border-slate-800/50 hover:border-primary-300 dark:hover:border-primary-700 transition-colors"
            >
              <p className="text-4xl lg:text-5xl font-bold bg-gradient-to-r from-primary-600 to-accent-600 bg-clip-text text-transparent">
                {stat.value}
              </p>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 font-medium">{stat.label}</p>
            </motion.div>
          ))}
        </motion.div>
      </section>

      {/* Features */}
      <section className="py-20 lg:py-32 px-4 sm:px-6 lg:px-8 bg-white dark:bg-slate-950">
        <div className="mx-auto max-w-7xl">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="text-center mb-16"
          >
            <h2 className="text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 dark:text-white mb-4">
              Built for <span className="bg-gradient-to-r from-primary-600 to-accent-600 bg-clip-text text-transparent">How YOU Learn</span>
            </h2>
            <p className="text-xl text-slate-600 dark:text-slate-300 max-w-2xl mx-auto">
              Every feature adapts to your cognitive profile — not the other way around.
            </p>
          </motion.div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((feature, i) => (
              <motion.div
                key={feature.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: 0.1 * i }}
              >
                <Card variant="hover" className="h-full">
                  <div className="flex items-center justify-center w-14 h-14 rounded-2xl bg-primary-100 dark:bg-primary-900/30 mb-4">
                    <feature.icon className="h-7 w-7 text-primary-600 dark:text-primary-400" />
                  </div>
                  <h3 className="text-xl font-semibold text-slate-900 dark:text-white mb-2">{feature.title}</h3>
                  <p className="text-slate-600 dark:text-slate-400">{feature.description}</p>
                </Card>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="py-20 lg:py-32 px-4 sm:px-6 lg:px-8 bg-slate-50 dark:bg-slate-900">
        <div className="mx-auto max-w-7xl">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-16"
          >
            <h2 className="text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 dark:text-white mb-4">
              From Syllabus to Mastery in <span className="bg-gradient-to-r from-primary-600 to-accent-600 bg-clip-text text-transparent">4 Steps</span>
            </h2>
          </motion.div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
            {[
              { step: '01', title: 'Take the Quiz', desc: '2-minute cognitive assessment maps your VARK + thinking preferences', icon: CheckCircle },
              { step: '02', title: 'Upload Syllabus', desc: 'Drag & drop any PDF — AI extracts topics, prerequisites, and difficulty', icon: BookOpen },
              { step: '03', title: 'Get Your Plan', desc: 'Personalized week-by-week schedule with modality-matched resources', icon: Target },
              { step: '04', title: 'Study & Master', desc: 'Adaptive questions, personalized explanations, real-time mastery tracking', icon: BarChart3 },
            ].map((item, i) => (
              <motion.div
                key={item.step}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: 0.1 * i }}
                className="relative"
              >
                <div className="flex items-start gap-4">
                  <div className="flex-shrink-0 w-12 h-12 rounded-2xl bg-gradient-to-br from-primary-600 to-accent-600 flex items-center justify-center text-white font-bold text-lg">
                    {item.step}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <item.icon className="h-5 w-5 text-primary-600 dark:text-primary-400" />
                      <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{item.title}</h3>
                    </div>
                    <p className="text-slate-600 dark:text-slate-400 ml-7">{item.desc}</p>
                  </div>
                </div>
                {i < 3 && (
                  <div className="absolute left-6 top-14 bottom-0 w-0.5 bg-gradient-to-b from-primary-300 to-transparent lg:hidden" />
                )}
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 lg:py-32 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-4xl text-center">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            className="rounded-3xl bg-gradient-to-br from-primary-600 via-primary-700 to-accent-700 p-10 lg:p-16"
          >
            <h2 className="text-4xl lg:text-5xl font-bold text-white mb-4">
              Ready to Meet Your Study Twin?
            </h2>
            <p className="text-xl text-primary-100 mb-8 max-w-2xl mx-auto">
              Join thousands of students who study smarter, not harder. 
              Free demo — no credit card, no account, instant access.
            </p>
            <Button onClick={login} size="xl" variant="secondary" className="gap-3 px-10 py-4 bg-white text-primary-700 hover:bg-primary-50">
              <Sparkles className="h-5 w-5" />
              Start Free Demo Now
              <ArrowRight className="h-5 w-5" />
            </Button>
          </motion.div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-12 px-4 sm:px-6 lg:px-8 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
        <div className="mx-auto max-w-7xl text-center text-slate-500 dark:text-slate-400 text-sm">
          <p>Built for Teens in AI Global Challenge 2027 • AI for Education Track</p>
          <p className="mt-2">Your data stays private. Demo sessions auto-expire in 2 hours.</p>
        </div>
      </footer>
    </div>
  );
}
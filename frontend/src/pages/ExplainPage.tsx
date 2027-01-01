import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Target, Search, Lightbulb, Brain, Copy, Share2, 
  ChevronLeft, ChevronRight, Sparkles, BookOpen, 
  Volume2, VolumeX, Heart, Flag, Download, X
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { explanationsApi, progressApi } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { cn, getModalityIcon, getModalityColor } from '../lib/utils';
import toast from 'react-hot-toast';
import type { ExplainResponse, LearningStyleProfileResponse } from '../types';

export function ExplainPage() {
  const { user, learning_profile } = useAuth();
  const [concept, setConcept] = useState('');
  const [explanation, setExplanation] = useState<ExplainResponse | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [history, setHistory] = useState<ExplainResponse[]>([]);
  const [suggestedConcepts, setSuggestedConcepts] = useState<Array<{topic_id: string; name: string; mastery: number}>>([]);
  const [activeTab, setActiveTab] = useState<'personalized' | 'standard'>('personalized');
  const [showShareModal, setShowShareModal] = useState(false);
  const [targetModality, setTargetModality] = useState<string>('');

  // Load suggested concepts
  useEffect(() => {
    if (user) {
      loadSuggestions();
    }
  }, [user]);

  const loadSuggestions = async () => {
    try {
      const res = await explanationsApi.getSuggested();
      setSuggestedConcepts(res.data.suggested_concepts || []);
    } catch (error) {
      console.error('Failed to load suggestions:', error);
    }
  };

  const handleExplain = async (conceptOverride?: string) => {
    const conceptText = (conceptOverride ?? concept).trim();
    if (!conceptText) return;
    setIsGenerating(true);
    try {
      const res = await explanationsApi.explain({
        concept: conceptText,
        target_modality: targetModality || undefined,
      });
      setExplanation(res.data);
      setConcept(conceptText);
      // Add to history
      setHistory(prev => [res.data, ...prev.slice(0, 9)]);
    } catch (error: any) {
      toast.error(error.message || 'Failed to generate explanation');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSuggestedClick = (suggestedConcept: string) => {
    handleExplain(suggestedConcept);
  };

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Copied to clipboard!');
    } catch {
      toast.error('Failed to copy');
    }
  };

  const handleShare = () => {
    if (!explanation) return;
    const shareText = `${explanation.concept} - Explained for ${learning_profile?.primary_modality || 'visual'} learners\n\n${explanation.personalized_explanation}`;
    
    if (navigator.share) {
      navigator.share({
        title: `Study Twin: ${explanation.concept}`,
        text: shareText,
      }).catch(() => {});
    } else {
      handleCopy(shareText);
    }
  };

  const modalityOptions = [
    { value: 'visual', label: 'Visual', icon: '👁️', desc: 'Diagrams & mental images' },
    { value: 'auditory', label: 'Auditory', icon: '👂', desc: 'Verbal walkthrough' },
    { value: 'reading', label: 'Reading', icon: '📖', desc: 'Structured text' },
    { value: 'kinesthetic', label: 'Kinesthetic', icon: '🤲', desc: 'Physical analogies' },
  ];

  const currentModality = targetModality || learning_profile?.primary_modality || 'visual';
  const modalityIcon = getModalityIcon(currentModality);

  return (
    <div className="min-h-[calc(100vh-2rem)] bg-slate-50 dark:bg-slate-950">
      {/* Header */}
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl sticky top-0 z-20">
        <div className="mx-auto max-w-4xl px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Button variant="ghost" size="sm" onClick={() => window.history.back()}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <div>
                <p className="text-sm text-slate-500 dark:text-slate-400">Concept Explorer</p>
                <h1 className="font-semibold text-slate-900 dark:text-white">Explain Any Concept</h1>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Badge variant="primary" className="gap-1" dot>
                <span className="text-lg">{modalityIcon}</span>
                {currentModality.charAt(0).toUpperCase() + currentModality.slice(1)} Mode
              </Badge>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-6 lg:py-8">
        {/* Search Input */}
        <Card className="mb-6">
          <div className="p-6">
            <div className="relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
              <input
                type="text"
                value={concept}
                onChange={(e) => setConcept(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleExplain()}
                placeholder="What concept would you like explained? (e.g., photosynthesis, derivatives, supply and demand)"
                className="w-full pl-12 pr-16 py-4 text-lg border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 focus:outline-none"
              />
              <div className="absolute right-4 top-1/2 -translate-y-1/2 flex items-center gap-2">
                <Button variant="ghost" size="sm" onClick={() => setConcept('')}>
                  <X className="h-4 w-4" />
                </Button>
                <Button onClick={() => handleExplain()} loading={isGenerating} disabled={!concept.trim()} className="gap-2">
                  <Sparkles className="h-4 w-4" />
                  Explain
                </Button>
              </div>
            </div>

            {/* Modality Selector */}
            <div className="mt-4 flex items-center gap-2 flex-wrap">
              <span className="text-sm text-slate-500 dark:text-slate-400">Explain as:</span>
              {modalityOptions.map(opt => (
                <button
                  key={opt.value}
                  onClick={() => setTargetModality(opt.value)}
                  className={cn(
                    'flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-medium transition-all',
                    targetModality === opt.value || (!targetModality && learning_profile?.primary_modality === opt.value)
                      ? 'bg-primary-600 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                  )}
                >
                  <span className="text-base">{opt.icon}</span>
                  <span className="hidden sm:inline">{opt.label}</span>
                </button>
              ))}
              <button
                onClick={() => setTargetModality('')}
                className={cn(
                  'flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-medium transition-all',
                  !targetModality && !learning_profile?.primary_modality
                    ? 'bg-primary-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                )}
              >
                <Sparkles className="h-4 w-4" />
                <span className="hidden sm:inline">Auto (My Style)</span>
              </button>
            </div>
          </div>
        </Card>

        {/* Suggested Concepts */}
        {suggestedConcepts.length > 0 && (
          <Card className="mb-6">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Lightbulb className="h-5 w-5 text-yellow-500" />
                Suggested from Your Study Plan
              </h3>
              <Badge variant="outline" className="gap-1">
                <Target className="h-3 w-3" />
                Low Mastery First
              </Badge>
            </div>
            <div className="p-4">
              <div className="flex flex-wrap gap-2">
                {suggestedConcepts.slice(0, 8).map(item => (
                  <button
                    key={item.topic_id}
                    onClick={() => handleSuggestedClick(item.name)}
                    className={cn(
                      'px-3 py-1.5 rounded-xl text-sm font-medium transition-all',
                      item.mastery < 0.3
                        ? 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300 hover:bg-red-100'
                        : item.mastery < 0.6
                        ? 'bg-yellow-50 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-300 hover:bg-yellow-100'
                        : 'bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-300 hover:bg-green-100'
                    )}
                  >
                    {item.name}
                    <Badge variant="default" className="ml-1 px-1.5 py-0.5 text-[10px]">
                      {Math.round(item.mastery * 100)}%
                    </Badge>
                  </button>
                ))}
              </div>
            </div>
          </Card>
        )}

        {/* Explanation Result */}
        <AnimatePresence mode="wait">
          {explanation && (
            <motion.div
              key="explanation"
              initial={{ opacity: 0, y: 20, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -20, scale: 0.98 }}
              transition={{ duration: 0.3 }}
            >
              {/* Tabs */}
              <div className="mb-4 border-b border-slate-200 dark:border-slate-800">
                <nav className="flex -mb-px" aria-label="Explanation views">
                  <button
                    onClick={() => setActiveTab('personalized')}
                    className={cn(
                      'px-4 py-3 text-sm font-medium border-b-2 transition-all',
                      activeTab === 'personalized'
                        ? 'border-primary-500 text-primary-600 dark:text-primary-400'
                        : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <span className="text-lg">{getModalityIcon(explanation.modality_used)}</span>
                      Personalized
                    </span>
                  </button>
                  <button
                    onClick={() => setActiveTab('standard')}
                    className={cn(
                      'px-4 py-3 text-sm font-medium border-b-2 transition-all',
                      activeTab === 'standard'
                        ? 'border-primary-500 text-primary-600 dark:text-primary-400'
                        : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <BookOpen className="h-4 w-4" />
                      Standard
                    </span>
                  </button>
                </nav>
              </div>

              {/* Explanation Content */}
              <Card>
                <div className="p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white">{explanation.concept}</h2>
                    <div className="flex items-center gap-2">
                      <Badge variant="primary" className="gap-1">
                        <span className="text-lg">{getModalityIcon(explanation.modality_used)}</span>
                        {explanation.modality_used.charAt(0).toUpperCase() + explanation.modality_used.slice(1)}
                      </Badge>
                      <Button variant="ghost" size="sm" onClick={() => handleCopy(explanation.personalized_explanation)} className="gap-1">
                        <Copy className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={handleShare} className="gap-1">
                        <Share2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                  <AnimatePresence mode="wait">
                    {activeTab === 'personalized' && (
                      <motion.div
                        key="personalized"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        className="space-y-6"
                      >
                        {/* Key Points */}
                        {explanation.key_points.length > 0 && (
                          <div>
                            <h3 className="font-semibold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
                              <Target className="h-5 w-5 text-primary-600" />
                              Key Points
                            </h3>
                            <ul className="space-y-2">
                              {explanation.key_points.map((point, i) => (
                                <li key={i} className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-primary-100 dark:bg-primary-900/30 flex items-center justify-center text-sm font-medium text-primary-700 dark:text-primary-300">
                                    {i + 1}
                                  </span>
                                  <p className="text-slate-700 dark:text-slate-300">{point}</p>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {/* Analogy */}
                        {explanation.analogy && (
                          <div className="p-4 rounded-xl bg-gradient-to-r from-yellow-50 to-orange-50 dark:from-yellow-900/20 dark:to-orange-900/20 border border-yellow-200 dark:border-yellow-800">
                            <h3 className="font-semibold text-slate-900 dark:text-white mb-2 flex items-center gap-2">
                              <Lightbulb className="h-5 w-5 text-yellow-500" />
                              Analogy
                            </h3>
                            <p className="text-slate-700 dark:text-slate-300">{explanation.analogy}</p>
                          </div>
                        )}

                        {/* Visual Description */}
                        {explanation.visual_description && (
                          <div className="p-4 rounded-xl bg-gradient-to-r from-purple-50 to-blue-50 dark:from-purple-900/20 dark:to-blue-900/20 border border-purple-200 dark:border-purple-800">
                            <h3 className="font-semibold text-slate-900 dark:text-white mb-2 flex items-center gap-2">
                              <Brain className="h-5 w-5 text-purple-500" />
                              Visual Mental Model
                            </h3>
                            <p className="text-slate-700 dark:text-slate-300">{explanation.visual_description}</p>
                          </div>
                        )}

                        {/* Main Explanation */}
                        <div className="prose prose-slate dark:prose-invert max-w-none pt-4 border-t border-slate-200 dark:border-slate-800">
                          <p className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                            {explanation.personalized_explanation}
                          </p>
                        </div>
                      </motion.div>
                    )}

                    {activeTab === 'standard' && (
                      <motion.div
                        key="standard"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        className="prose prose-slate dark:prose-invert max-w-none"
                      >
                        <p className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                          {explanation.standard_explanation}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </Card>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Empty State */}
        {!explanation && !isGenerating && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center py-20"
          >
            <Card className="max-w-2xl mx-auto">
              <div className="p-12 space-y-6">
                <div className="w-24 h-24 mx-auto rounded-2xl bg-gradient-to-br from-primary-600 to-accent-600 flex items-center justify-center">
                  <Target className="h-12 w-12 text-white" />
                </div>
                <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Ask Your Study Twin Anything</h2>
                <p className="text-slate-600 dark:text-slate-400">
                  Type any concept above and get a personalized explanation tailored to your learning style. 
                  Your Study Twin adapts analogies, structure, and depth to how YOU think.
                </p>
                <div className="grid grid-cols-2 gap-4 pt-4">
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-left">
                    <p className="font-medium text-slate-900 dark:text-white mb-2">Try asking:</p>
                    <ul className="space-y-1 text-sm text-slate-600 dark:text-slate-400">
                      <li>• "How does photosynthesis work?"</li>
                      <li>• "Explain the chain rule in calculus"</li>
                      <li>• "What is supply and demand?"</li>
                      <li>• "How do neural networks learn?"</li>
                    </ul>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-left">
                    <p className="font-medium text-slate-900 dark:text-white mb-2">Your Twin will:</p>
                    <ul className="space-y-1 text-sm text-slate-600 dark:text-slate-400">
                      <li>• Use your preferred modality</li>
                      <li>• Match your explanation style</li>
                      <li>• Adjust for working memory</li>
                      <li>• Include analogies if you like them</li>
                    </ul>
                  </div>
                </div>
              </div>
            </Card>
          </motion.div>
        )}

        {/* History */}
        {history.length > 0 && (
          <Card className="mt-8">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-semibold text-slate-900 dark:text-white">Recent Explanations</h3>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {history.slice(0, 5).map((item, i) => (
                <div key={i} className="p-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer" onClick={() => setExplanation(item)}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className="text-2xl">{getModalityIcon(item.modality_used)}</span>
                      <div>
                        <p className="font-medium text-slate-900 dark:text-white">{item.concept}</p>
                        <p className="text-sm text-slate-500 dark:text-slate-400">
                          {item.modality_used} • {item.key_points.length} key points
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="h-5 w-5 text-slate-400" />
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}
      </main>
    </div>
  );
}
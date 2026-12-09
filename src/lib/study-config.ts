export const plans = [
  { name: 'Free', price: import.meta.env['VITE_FREE_PRICE'] || '$0', period: 'forever', description: 'A smarter way to get started.', features: ['Limited document uploads', 'Basic AI summaries', 'Basic quizzes & flashcards', 'Document-based AI chat'] },
  { name: 'Pro', price: import.meta.env['VITE_PRO_PRICE'] || 'Coming soon', period: 'pricing to be announced', description: 'For your next academic breakthrough.', features: ['Higher document & question limits', 'Advanced, in-depth summaries', 'More practice quizzes', 'Flashcards with fair-use limits', 'Advanced learning analytics'] },
  { name: 'School', price: import.meta.env['VITE_SCHOOL_PRICE'] || 'Let’s talk', period: 'for your institution', description: 'Empower an entire learning community.', features: ['Student & teacher accounts', 'Organization dashboard', 'Shared learning materials', 'Organization-level analytics', 'Dedicated onboarding'] },
];
export const sampleDocuments = [
  { id: 'sample-biology', name: 'Introduction to Biology.pdf', type: 'PDF', pages: 24, uploaded_at: 'Sample · Dec 8', status: 'Ready' as const },
  { id: 'sample-psychology', name: 'Cognitive Psychology.pdf', type: 'PDF', pages: 18, uploaded_at: 'Sample · Dec 7', status: 'Ready' as const },
  { id: 'sample-math', name: 'Calculus — Chapter 3.pdf', type: 'PDF', pages: 32, uploaded_at: 'Sample · Dec 6', status: 'Ready' as const },
];
export const sampleDashboard = { total_documents: 12, study_sessions: 28, quizzes_completed: 16, average_score: 86, streak: 7, weekly_activity: [{day:'Mon',sessions:2},{day:'Tue',sessions:3},{day:'Wed',sessions:2},{day:'Thu',sessions:4},{day:'Fri',sessions:3},{day:'Sat',sessions:5},{day:'Sun',sessions:4}], recent_documents: sampleDocuments, recent_activity: [{title:'Completed a Biology practice quiz', time:'Sample · 2 hours ago'},{title:'Reviewed 12 psychology flashcards',time:'Sample · 4 hours ago'},{title:'Uploaded Calculus — Chapter 3',time:'Sample · Yesterday'}] };
export function pageHead(title: string, description: string) { return { meta: [{title:`${title} | StudyMind AI`},{name:'description',content:description},{property:'og:title',content:`${title} | StudyMind AI`},{property:'og:description',content:description},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary_large_image'}] }; }

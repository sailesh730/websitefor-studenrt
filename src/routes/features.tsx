import { createFileRoute } from '@tanstack/react-router';
import { MarketingNav, Footer, PricingCards, DemoLink } from '../components/study/marketing';
import { FeatureGrid } from '../components/study/features';
import { pageHead } from '../lib/study-config';
export const Route = createFileRoute('/features')({ head:()=>pageHead('Features','A complete toolkit for your next breakthrough'), component:Page });
function Page() { return <><MarketingNav/><main><section className="content-hero"><div className="container"><span className="section-kicker">STUDYMIND AI · FEATURES</span><h1>A complete toolkit for your next breakthrough</h1><p>Learn smarter. Understand faster. Remember longer.</p></div></section><section className="container section"><FeatureGrid/></section></main><Footer/></>; }

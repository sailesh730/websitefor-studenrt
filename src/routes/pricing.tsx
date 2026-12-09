import { createFileRoute } from '@tanstack/react-router';
import { MarketingNav, Footer, PricingCards, DemoLink } from '../components/study/marketing';
import { FeatureGrid } from '../components/study/features';
import { pageHead } from '../lib/study-config';
export const Route = createFileRoute('/pricing')({ head:()=>pageHead('Pricing','A plan for every curious mind'), component:Page });
function Page() { return <><MarketingNav/><main><section className="content-hero"><div className="container"><span className="section-kicker">STUDYMIND AI · PRICING</span><h1>A plan for every curious mind</h1><p>Learn smarter. Understand faster. Remember longer.</p></div></section><section className="container section"><PricingCards/></section></main><Footer/></>; }

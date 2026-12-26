import type { NativeSitePreset } from './website-presets';

/** Shared exporter CSS: each native preset is usable in preview, editing and publication. */
export function nativeWebsitePresetCss(preset: NativeSitePreset): string {
  const [col, row] = preset.tile ?? [0, 0];
  const common = `
    body { background-image:none; }
    .container { max-width:1280px; padding-inline: clamp(20px,5vw,64px); }
    .site-header, .site-header.scrolled { background:var(--bg); backdrop-filter:none; box-shadow:none; }
    .header-inner {height:80px;}
    .nav-mobile{background:var(--bg);color:var(--ink);}
    .brand-monogram {display:none;}
    .brand-wordmark {font-size:26px; font-weight:600; letter-spacing:-.045em;}
    .nav-links {gap:28px;font-size:13px;}
    .hero::before,.hero::after,.pill::before,.btn-primary::before,.bento-card::before,.feature-card::before,.diff-card::before,.cta-box::before {display:none;}
    .pill {padding:0;border:0;border-radius:0;background:none;letter-spacing:.16em;font-size:11px;line-height:1.5;color:var(--muted);font-weight:700;}
    .pill .niche-ico {display:none;}
    h1 {letter-spacing:-.055em;font-weight:500;font-size:clamp(43px,6.3vw,91px);line-height:.99;color:var(--ink);background:none;overflow-wrap:anywhere;}
    h2 {font-weight:500;letter-spacing:-.04em;font-size:clamp(30px,4vw,56px);line-height:1.06;}
    .lead {font-size:clamp(15px,1.5vw,19px);line-height:1.6;max-width:42ch;}
    .btn-primary,.btn-ghost{border-radius:4px;box-shadow:none;padding:14px 24px;min-height:46px;}
    .btn-sm{min-height:0;padding:10px 17px}
    .hero{padding:clamp(24px,4.8vw,66px) 0 clamp(52px,6vw,86px);}
    .hero-grid{gap:clamp(24px,5vw,70px);}
    .hero-media{border:0;box-shadow:none;border-radius:0;background:var(--bg-alt);}
    .hero-media:hover{transform:none;}
    .hero-media img {aspect-ratio:4/5;object-fit:cover;}
    .hero-media .preset-photo {width:100%;aspect-ratio:3/4;display:block;position:relative;overflow:hidden;}
    ${preset.tile
      ? `.hero-media .preset-photo img {position:absolute;width:400%;height:200%;max-width:none;aspect-ratio:auto;object-fit:fill;left:-${col*100}%;top:-${row*100}%;transition:none;}`
      : '.hero-media .preset-photo img {width:100%;height:100%;object-fit:cover;aspect-ratio:auto;}'}

    .hero-media:hover .preset-photo img{transform:none;}
    .media-badge{display:none}
    .section{padding-block:clamp(54px,8vw,105px);}
    .hero.section{padding-block:clamp(24px,5vw,64px);}
    .sec-head{max-width:650px;}
    .bento-card,.feature-card,.diff-card,.cta-box {border-radius:0;box-shadow:none;background:transparent;}
    .feature-card:hover,.bento-card:hover,.diff-card:hover{transform:none;box-shadow:none;}
    .feature-top,.card-index{display:none;}
    .card-link{color:var(--ink);text-decoration:underline;text-underline-offset:4px;}
    .eyebrow{color:var(--muted);}
    .feature-card h3 {font-size:clamp(19px,2vw,26px);font-weight:500;}
    .cards-3,.bento-grid,.gallery-grid {gap:16px;}
    .cards-3{grid-template-columns:repeat(3,minmax(0,1fr));}
    .bento-card{padding:28px;}
    .form-row input,.contact-form textarea {border-radius:4px;}
    .faq-item {border-radius:0;border-width:0 0 1px;padding-inline:0;background:transparent;}
    .cta-box{border-width:1px 0;}
    .cl-agent-btn,.wa-float{border-radius:6px;}
    @media(max-width:820px){
      .container{padding-inline:20px;}
      .header-inner{height:64px;gap:8px;}
      .brand-wordmark{font-size:20px;max-width:46vw;overflow-wrap:anywhere;}
      .hero-grid{grid-template-columns:minmax(0,1fr);gap:24px;}
      .hero-copy{min-width:0}
      .hero.section{padding-block:30px;}
      .hero-media .preset-photo{aspect-ratio:3/4}
      .cards-3,.bento-grid,.gallery-grid{grid-template-columns:minmax(0,1fr);}
      .section{padding-block:48px;}
      h1{font-size:clamp(38px,10vw,56px);}
      .actions{margin-top:24px;gap:8px;}
      .hero-media-wide{margin-top:28px;}
      .cta-box{padding:24px 0;}
    }
  `;
  const variants: Record<NativeSitePreset['id'], string> = {
    brasa: `
      :root{--bg:#170E0A;--bg-alt:#221510;--ink:#F9EDE0;--muted:#CBB7A6;--border:#5B4233}
      .hero-grid{grid-template-columns:.9fr 1.1fr;}
      .hero{border-bottom:1px solid var(--border);}
      .hero h1{font-style:italic;}
      .hero-media {border-radius:52% 52% 0 0;}
      .hero-copy{padding-block:24px;}
      .feature-card{border-width:1px 0 0;}
      @media(max-width:820px){.hero-grid{grid-template-columns:1fr}.hero-media{border-radius:48% 48% 0 0}}
    `,
    vertice:`
      :root{--bg:#F2F1E9;--bg-alt:#E5E6DC;--ink:#242C25;--muted:#596358;--border:#C7CEC1}
      .hero-grid{grid-template-columns:1fr 1.15fr;align-items:end;}
      .hero h1{font-size:clamp(46px,6vw,82px)}
      .hero-copy{border-top:1px solid var(--border);padding-top:30px;padding-bottom:24px;}
      .hero-media{border-radius:2px 2px 88px 2px;}
      .btn-primary{background:var(--ink);color:var(--bg);}
      .feature-card{border-width:0 0 1px;padding-inline:0;}
      @media(max-width:820px){.hero-grid{grid-template-columns:1fr}.hero-media{border-radius:0 0 48px 0}}
    `,
    aureva:`
      :root{--bg:#F7F8F4;--bg-alt:#E9EFE8;--ink:#254436;--muted:#52665B;--border:#CAD8CE}
      .hero-copy{padding-block:28px;}
      .hero-media{border-radius:32px 32px 140px 32px;}
      .btn-primary,.btn-ghost{border-radius:999px;}
      .feature-card{border:1px solid var(--border);border-radius:18px;background:var(--bg);}
      .site-header .btn-primary{background:var(--ink);color:#fff;}
      @media(max-width:820px){.hero-media{border-radius:24px 24px 72px 24px}}
    `,
    lunera:`
      :root{--bg:#F7F2EB;--bg-alt:#ECE1D5;--ink:#2D2421;--muted:#695A50;--border:#D8CBBE}
      .hero-grid{grid-template-columns:.78fr 1.22fr;align-items:center;}
      .hero-copy{padding-block:32px;}
      .hero-media{border-radius:0;}
      .hero h1{font-size:clamp(50px,7vw,102px);font-weight:400;}
      .brand-wordmark{letter-spacing:.12em;text-transform:uppercase;}
      .btn-primary{background:var(--ink);color:#fff;}
      .feature-card{border-width:0 0 1px;padding-inline:0;}
      @media(max-width:820px){.hero-grid{grid-template-columns:1fr}.hero h1{font-size:clamp(42px,11vw,60px)}}
    `,
    navalha:`
      :root{--bg:#111916;--bg-alt:#1D2923;--ink:#F7EDE0;--muted:#C4C5AE;--border:#3F5147}
      .hero-grid{grid-template-columns:1fr 1fr;}
      .hero h1{font-weight:600;letter-spacing:-.045em;}
      .hero-copy{border-left:3px solid var(--accent);padding-left:24px;}
      .hero-media{border:1px solid var(--border);padding:10px;background:#13201A;}
      .feature-card{border-width:1px 0 0;}
      @media(max-width:820px){.hero-grid{grid-template-columns:1fr}.hero-copy{padding-left:14px}}
    `,
    patuzu:`
      :root{--bg:#FFF9E9;--bg-alt:#F3E8CD;--ink:#173E3A;--muted:#4E6960;--border:#D6D8BB}
      h1,h2,h3{font-weight:700;letter-spacing:-.05em;}
      .hero-media{border-radius:48% 48% 32px 32px;background:#F2D989;}
      .btn-primary,.btn-ghost{border-radius:999px;}
      .feature-card{border-radius:22px;background:#FFFCF5;border:1px solid var(--border);}
      .hero-copy{padding-block:12px;}
    `,
    nexori:`
      :root{--bg:#0B1021;--bg-alt:#151D36;--ink:#F0F3FF;--muted:#ABB7D1;--border:#303C5D}
      .brand-wordmark{font-weight:700;letter-spacing:-.06em;}
      .hero-centered h1{font-weight:700;max-width:14ch;margin-left:auto;margin-right:auto;}
      .hero-centered .lead{max-width:55ch;}
      .hero-media-wide{max-width:440px;margin-top:32px;}
      .hero-media-wide .hero-media{border-radius:20px;border:1px solid #44517A;}
      .hero-media-wide .preset-photo{aspect-ratio:3/4;margin:auto;}
      .feature-card{border:1px solid var(--border);border-radius:14px;background:var(--bg-alt);}
      .btn-primary{border-radius:10px;}
    `,
    velluna:`
      :root{--bg:#F4F0E5;--bg-alt:#E7E2D2;--ink:#353C2A;--muted:#626B52;--border:#C8CAB7}
      .hero-grid{grid-template-columns:1.12fr .88fr;}
      .hero-copy{order:2;border-top:1px solid var(--border);padding-top:28px;}
      .hero-media{order:1;border-radius:10px;}
      .brand-wordmark{letter-spacing:.14em;font-weight:400;text-transform:uppercase;}
      .feature-card{border-width:1px 0 0;}
      .btn-primary{background:var(--ink);color:#fff;}
      @media(max-width:820px){.hero-grid{grid-template-columns:1fr}.hero-copy{order:1}.hero-media{order:2}}
    `,
    pulso:`
      :root{--bg:#111412;--bg-alt:#1E231E;--ink:#F4F7F1;--muted:#B5BEB2;--border:#394338}
      .hero-grid{grid-template-columns:1fr 1.1fr;align-items:center;}
      .hero h1{font-weight:800;font-size:clamp(48px,7vw,100px);letter-spacing:-.07em;}
      .hero-copy{padding-block:28px;border-left:4px solid var(--accent);padding-left:24px;}
      .hero-media{border-radius:6px 72px 6px 6px;}
      .hero-media .preset-photo{aspect-ratio:5/4;}
      .feature-card{background:var(--bg-alt);border:1px solid var(--border);}
      @media(max-width:820px){.hero-grid{grid-template-columns:1fr}.hero-copy{padding-left:14px}.hero h1{font-size:clamp(42px,11vw,65px)}.hero-media{border-radius:6px 40px 6px 6px}}
    `,
    maralto:`
      :root{--bg:#F7F5EE;--bg-alt:#E8EDE9;--ink:#1F403F;--muted:#526D69;--border:#C4D5D1}
      .hero-centered h1{max-width:16ch;margin-inline:auto;}
      .hero-centered .lead{max-width:56ch;margin-inline:auto;}
      .hero-media-wide{max-width:1100px;}
      .hero-media-wide .hero-media{border-radius:120px 120px 4px 4px;}
      .hero-media .preset-photo{aspect-ratio:2.3/1;}
      .btn-primary,.btn-ghost{border-radius:999px;}
      .feature-card{border-width:1px 0 0;padding-inline:0;}
      @media(max-width:820px){.hero-media-wide .hero-media{border-radius:54px 54px 4px 4px}.hero-media .preset-photo{aspect-ratio:4/3}}
    `,
    veritas:`
      :root{--bg:#161D27;--bg-alt:#202B38;--ink:#F2EFE7;--muted:#BEC5CA;--border:#394957}
      .hero-grid{grid-template-columns:1.12fr .88fr;align-items:end;}
      .hero-copy{padding-block:28px;border-top:1px solid var(--accent);}
      .hero h1{font-size:clamp(43px,6vw,80px);font-weight:400;}
      .hero-media{border:1px solid var(--border);padding:10px;}
      .hero-media .preset-photo{aspect-ratio:4/5;}
      .feature-card{border-width:1px 0 0;}
      @media(max-width:820px){.hero-grid{grid-template-columns:1fr}.hero h1{font-size:clamp(38px,10vw,56px)}}
    `,
    floratta:`
      :root{--bg:#FBF6F1;--bg-alt:#F2E3E4;--ink:#48323B;--muted:#78616A;--border:#DEC9CF}
      .hero-grid{grid-template-columns:1fr 1fr;}
      .hero h1{font-weight:400;font-style:italic;}
      .hero-media{border-radius:48% 48% 8px 8px;padding:12px;background:var(--bg-alt);}
      .hero-media .preset-photo{aspect-ratio:1/1;border-radius:48% 48% 0 0;}
      .btn-primary,.btn-ghost{border-radius:999px;}
      .feature-card{background:var(--bg-alt);border-radius:20px 20px 4px 4px;}
      @media(max-width:820px){.hero-grid{grid-template-columns:1fr}}
    `,
    lume:`
      :root{--bg:#1D1B19;--bg-alt:#28231F;--ink:#F6F1E9;--muted:#C9BEB4;--border:#4A4037}
      .hero-grid{grid-template-columns:1.2fr .8fr;align-items:end;}
      .hero-copy{order:2;padding-block:30px;}
      .hero-media{order:1;}
      .hero-media .preset-photo{aspect-ratio:5/4;}
      .hero h1{font-size:clamp(44px,6vw,88px);font-weight:400;}
      .brand-wordmark{font-weight:400;letter-spacing:.1em;}
      .feature-card{border-width:0 0 1px;padding-inline:0;}
      @media(max-width:820px){.hero-grid{grid-template-columns:1fr}.hero-copy{order:1}.hero-media{order:2}.hero h1{font-size:clamp(40px,10vw,56px)}}
    `,
    alicerce:`
      :root{--bg:#F2F1EC;--bg-alt:#DFE1D9;--ink:#242C29;--muted:#55635A;--border:#CDD1C8}
      .hero-grid{grid-template-columns:1fr 1.22fr;}
      .hero-copy{border-top:4px solid var(--accent);padding-top:30px;}
      .hero h1{font-weight:800;font-size:clamp(43px,6vw,84px);}
      .hero-media .preset-photo{aspect-ratio:4/3;}
      .feature-card{border:1px solid var(--border);background:var(--bg-alt);}
      @media(max-width:820px){.hero-grid{grid-template-columns:1fr}.hero h1{font-size:clamp(40px,10vw,57px)}}
    `,
  };
  const motion = preset.photoUrl ? `
    @media(prefers-reduced-motion:no-preference){
      .hero-copy,.hero-centered>h1{animation:cl-native-enter .65s cubic-bezier(.2,.7,.25,1) both;}
      .hero-media .preset-photo img{transition:transform .5s ease;}
      @media(hover:hover){.hero-media:hover .preset-photo img{transform:scale(1.035);}}
      @keyframes cl-native-enter{from{opacity:.15;transform:translateY(14px)}to{opacity:1;transform:translateY(0)}}
    }
  ` : '';
  return common + variants[preset.id] + motion;
}

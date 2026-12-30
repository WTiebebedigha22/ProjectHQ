"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

type Guide = {
  category: string;
  title: string;
  summary: string;
  time: string;
  steps: string[];
  tips: string[];
  links?: { label: string; href: string }[];
};

const guides: Guide[] = [
  {
    category: "Research tools",
    title: "Connect Zotero to Microsoft Word",
    summary: "Collect sources, insert properly formatted in-text citations and generate a bibliography without typing every reference manually.",
    time: "15–25 minutes",
    steps: [
      "Download and install Zotero Desktop from zotero.org. Open it at least once after installation.",
      "Install the Zotero Connector extension for your browser (Chrome, Firefox, Edge or Safari). It lets you save articles and book records while browsing.",
      "In Zotero Desktop, open Settings/Preferences → Cite → Word Processors. Select Install Microsoft Word Add-in. The Word plugin is normally bundled with Zotero and may install automatically.",
      "Close and reopen Microsoft Word. Open a document and look for the Zotero tab in the ribbon. Keep Zotero Desktop running while you cite.",
      "In Word, place the cursor where the citation belongs. Choose Zotero → Add/Edit Citation, select the required source in the search box and press Enter.",
      "At the end of the document, place the cursor under the References heading and choose Add/Edit Bibliography. Zotero builds the bibliography from cited sources.",
      "Choose Document Preferences in the Zotero tab to select the citation style required by your institution or supervisor (for example APA 7th). Use Refresh after correcting source details or changing citations."
    ],
    tips: [
      "Check every imported item's author, title, date, journal, DOI and publisher. Browser imports can contain incomplete or incorrect metadata.",
      "Do not type over Zotero-generated bibliography entries. Correct the source in Zotero and refresh the Word document; manual edits can be overwritten.",
      "Save a backup before using Unlink Citations. Unlinking removes the live citation fields and is generally irreversible.",
      "If the Zotero tab is missing, restart Word and Zotero, then reinstall the add-in from Settings/Preferences → Cite → Word Processors."
    ],
    links: [
      { label: "Download Zotero", href: "https://www.zotero.org/download/" },
      { label: "Official Word plugin installation", href: "https://www.zotero.org/support/word_processor_plugin_installation" },
      { label: "Using citations and bibliography in Word", href: "https://www.zotero.org/support/word_processor_plugin_usage" }
    ]
  },
  {
    category: "Microsoft Word",
    title: "Create an automatic table of contents",
    summary: "Use Word heading styles so your contents page updates when chapters or page numbers change.",
    time: "10 minutes",
    steps: [
      "Apply Heading 1 to main chapter titles, Heading 2 to major sections and Heading 3 to subsections. Find these styles under Home → Styles.",
      "Do not create headings by only making text bold or larger. Word needs actual heading styles to build the contents page.",
      "Place the cursor where the contents page should appear, usually after the preliminary pages.",
      "Select References → Table of Contents and choose an Automatic Table.",
      "When the document changes, right-click the table and choose Update Field/Update Table. Select Update entire table if headings have changed."
    ],
    tips: [
      "Modify the built-in heading styles if you need a different font or spacing; this keeps the document structure intact.",
      "Use page breaks (Ctrl + Enter) before new chapters instead of pressing Enter repeatedly.",
      "Check that every chapter heading appears in the contents page before exporting your final PDF."
    ],
    links: [{ label: "Microsoft Support: automatic table of contents", href: "https://support.microsoft.com/en-us/word/training/insert-a-table-of-contents" }]
  },
  {
    category: "Research skills",
    title: "Choose and narrow a research topic",
    summary: "Turn a broad area of interest into a focused, researchable question.",
    time: "20–40 minutes",
    steps: [
      "Start with an area you genuinely want to understand. Write down the problem, not just the subject area.",
      "Identify the context: who or what is affected, where the issue occurs and the period you want to study.",
      "Search for recent scholarly work to see what is already known and where authors identify unanswered questions.",
      "Narrow the topic until the population, key concepts or variables, setting and scope are clear.",
      "Draft one main research question and a small number of objectives that directly help answer it.",
      "Check feasibility: access to data or participants, time, tools, cost, ethics approval and available literature.",
      "Discuss the draft with your supervisor before collecting data or committing to a final title."
    ],
    tips: [
      "Avoid titles that promise to solve a problem that your study cannot realistically investigate.",
      "Make sure each objective can be answered using a method and evidence you can actually obtain.",
      "A topic should be specific enough to study, but not so narrow that credible sources are unavailable."
    ]
  },
  {
    category: "Literature review",
    title: "Find and organise credible academic sources",
    summary: "Build a useful reading collection and keep track of what each source contributes.",
    time: "30 minutes to get started",
    steps: [
      "Search scholarly databases and library catalogues using several combinations of keywords and synonyms.",
      "Start with recent review papers to understand the topic, then follow their references to important primary studies.",
      "Prioritise peer-reviewed articles, academic books, official datasets and reputable institutional publications where appropriate.",
      "Read the abstract first, then the methods, findings, limitations and conclusion. Read the full paper when it is relevant.",
      "Record each source's research question, method, sample or data, key findings, limitations and relevance to your study.",
      "Group sources by themes, debates, methods or findings rather than writing one disconnected paragraph per paper.",
      "Compare sources: identify agreement, disagreement, changes over time and gaps your study can reasonably address."
    ],
    tips: [
      "Do not treat the number of sources as a substitute for critical analysis.",
      "Verify that a source really supports the statement you attach to it.",
      "Keep a search log with databases, keywords and dates so you can repeat or refine your search."
    ],
    links: [{ label: "Google Scholar", href: "https://scholar.google.com/" }, { label: "Crossref search", href: "https://search.crossref.org/" }]
  },
  {
    category: "Referencing & integrity",
    title: "Cite sources and avoid plagiarism",
    summary: "Give credit for ideas, quotations, data, images and methods—and keep your references accurate.",
    time: "Use throughout your project",
    steps: [
      "Find out which citation style and edition your department or supervisor requires. Follow that guide consistently.",
      "Add a citation whenever you use another person's idea, evidence, wording, data, figure or method.",
      "For a direct quotation, use quotation marks or the required block format and include a page or location number where available.",
      "When paraphrasing, read until you understand the idea, write it in your own structure and wording, then cite the original source.",
      "Keep a record of full source details when you first save or read a source; do not rely on browser history.",
      "Check that every in-text citation has a matching reference-list entry and that every entry is actually cited, unless the required style says otherwise.",
      "Review quotations, paraphrases, figures and tables before submission. Similarity reports are prompts for review, not proof of originality by themselves."
    ],
    tips: [
      "Changing a few words in a sentence is not sufficient paraphrasing.",
      "Never invent references, DOIs, page numbers, survey results or quotations.",
      "Follow your institution's rules for AI tools and disclose their use when required. You remain responsible for verifying all submitted content."
    ]
  },
  {
    category: "Microsoft Word",
    title: "Format a long project document cleanly",
    summary: "Use consistent styles, section breaks, page numbering and captions instead of manual spacing.",
    time: "20–30 minutes",
    steps: [
      "Confirm the required page size, margins, font, line spacing and paragraph rules with your supervisor or official handbook.",
      "Set document-wide defaults through the Layout and Paragraph settings rather than formatting every page separately.",
      "Use Heading styles for chapters and sections, and keep heading levels in a logical order.",
      "Use a section break when preliminary pages and main chapters need different numbering or headers.",
      "Use Insert → Page Number to add page numbers. Use Link to Previous carefully when section headers or footers must differ.",
      "Use References → Insert Caption for figures and tables. Use cross-references where you need to refer to them in the text.",
      "Generate the automatic contents page after the heading structure is stable, then update all fields before final export."
    ],
    tips: [
      "Do not align text with repeated spaces or tabs. Use paragraph settings, tab stops or tables where appropriate.",
      "Use Ctrl + Enter for a page break; avoid repeated blank lines.",
      "Keep an editable DOCX master and export a separate PDF for submission."
    ]
  },
  {
    category: "Methods & data",
    title: "Plan questionnaires, interviews and data collection",
    summary: "Collect information ethically and make sure your instrument measures what your research asks.",
    time: "Before collecting data",
    steps: [
      "Map each research objective to the information you need. Do not collect personal data without a clear reason.",
      "Choose a suitable method: questionnaire, interview, observation, document analysis, experiment or an appropriate combination.",
      "Write clear, neutral questions. Avoid leading, double-barrelled or confusing questions.",
      "Decide who is eligible to participate, how participants will be approached and how responses will be stored securely.",
      "Obtain supervisor and institutional ethics approval where required before recruiting participants or collecting sensitive information.",
      "Pilot the instrument with a small appropriate group and revise unclear questions.",
      "Document the sampling approach, dates, procedures, missing data and any deviations from the original plan."
    ],
    tips: [
      "Participation should be informed and voluntary, with privacy and withdrawal arrangements explained.",
      "Never fabricate, alter or selectively hide results to fit an expected conclusion.",
      "Remove identifying details from datasets where possible and restrict access to raw responses."
    ]
  },
  {
    category: "Analysis & results",
    title: "Organise and analyse your project data",
    summary: "Create a transparent path from raw data to findings, tables and conclusions.",
    time: "Plan before analysis",
    steps: [
      "Keep an untouched copy of the raw data and do analysis on a separate working copy.",
      "Create a data dictionary explaining each variable, its meaning, units, allowed values and missing-value codes.",
      "Check for duplicates, inconsistent labels, impossible values and missing responses. Record every cleaning decision.",
      "Choose analysis methods that match the research questions, data type, sample and study design.",
      "Label tables and figures clearly, state units and sample sizes, and explain the key pattern in the text.",
      "Separate results (what the data show) from discussion (how the findings relate to prior work and possible explanations).",
      "Keep scripts, formulas or analysis steps so another person can understand how the results were produced."
    ],
    tips: [
      "Do not claim causation from a design that only supports association.",
      "Report limitations and unexpected findings honestly.",
      "Avoid displaying identifiable participant information in tables, screenshots or appendices."
    ]
  },
  {
    category: "Presentation & defence",
    title: "Prepare a clear project presentation and defence",
    summary: "Explain the problem, approach, findings and contribution without overcrowding your slides.",
    time: "Start several days before",
    steps: [
      "Check the presentation duration and required structure with your supervisor.",
      "Build a simple story: problem, aim/objectives, method, key findings, conclusion and recommendations.",
      "Use one main idea per slide. Prefer readable text, labelled charts and relevant visuals over paragraphs.",
      "Make sure every chart can be understood without guessing what its axes, units or sample size mean.",
      "Rehearse aloud with a timer. Practise explaining your method and findings without reading directly from slides.",
      "Prepare for questions about why you chose the topic, your methods, limitations, evidence and practical implications.",
      "Test the presentation on the device or software you will use, and keep a PDF backup."
    ],
    tips: [
      "Be honest when you do not know an answer. Explain what your evidence supports and what remains uncertain.",
      "Do not add results to slides that are not present in your approved analysis.",
      "Keep a copy of your project, slides and supporting files in more than one safe location."
    ]
  },
  {
    category: "Project management",
    title: "Manage supervisor feedback, deadlines and backups",
    summary: "Keep a reliable record of decisions and avoid losing work near submission.",
    time: "Set up once, maintain weekly",
    steps: [
      "Break the project into small deliverables: topic approval, proposal, literature review, method, data collection, analysis, draft, revision and final submission.",
      "Give each task a realistic due date and add a buffer for feedback, corrections and technical problems.",
      "After each supervisor meeting, record decisions, action items, responsible person and target date.",
      "Use clear file names such as Project_Chapter2_Draft_2026-12-30.docx and keep older versions when major revisions are made.",
      "Store working files in a backed-up location and maintain a separate copy on another trusted device or storage service.",
      "Before submission, check the final document, appendices, references, figures, required forms and file format against the official checklist."
    ],
    tips: [
      "Do not overwrite the only copy of a supervisor-reviewed draft.",
      "Use version history in cloud storage or a version-control tool where appropriate.",
      "Keep private participant data and sensitive project files access-controlled."
    ]
  }
];

const categories = ["All guides", ...Array.from(new Set(guides.map((guide) => guide.category)))];

export default function GuidesPage() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All guides");
  const filtered = useMemo(() => guides.filter((guide) => {
    const matchesCategory = category === "All guides" || guide.category === category;
    const haystack = [guide.title, guide.summary, guide.category, ...guide.steps, ...guide.tips].join(" ").toLowerCase();
    return matchesCategory && haystack.includes(query.trim().toLowerCase());
  }), [category, query]);

  return (
    <main className="shell">
      <header className="nav">
        <Link className="brand" href="/">Project<span>HQ</span></Link>
        <nav className="navlinks">
          <Link className="btn ghost" href="/">Home</Link>
          <Link className="btn ghost" href="/dashboard">Dashboard</Link>
        </nav>
      </header>
      <section className="guides-hero">
        <div className="eyebrow">The student knowledge hub</div>
        <h1>Practical guides for every stage of your academic project.</h1>
        <p>Clear, step-by-step help with research tools, writing, referencing, data, presentations and project planning. These resources are general student guides—not restricted to a school, department or course.</p>
        <div className="guides-search">
          <label className="sr-only" htmlFor="guide-search">Search guides</label>
          <input id="guide-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search Zotero, Word, literature review, data…" />
        </div>
        <div className="guide-categories" aria-label="Filter guides by category">
          {categories.map((item) => <button key={item} className={category === item ? "guide-chip active" : "guide-chip"} onClick={() => setCategory(item)}>{item}</button>)}
        </div>
      </section>
      <section className="guides-section">
        <div className="sectionHead">
          <div><div className="eyebrow">Browse resources</div><h2>Student guides</h2><p className="muted">{filtered.length} {filtered.length === 1 ? "guide" : "guides"} available</p></div>
        </div>
        {filtered.length === 0 ? <div className="card empty-state"><h2>No matching guides</h2><p className="muted">Try a different search term or category.</p><button className="btn ghost" onClick={() => { setQuery(""); setCategory("All guides"); }}>Clear filters</button></div> :
          <div className="guides-grid">{filtered.map((guide, index) => <article className="guide-card" key={guide.title}>
            <div className="guide-card-top"><span className="guide-category">{guide.category}</span><small>{guide.time}</small></div>
            <h3>{guide.title}</h3><p className="guide-summary">{guide.summary}</p>
            <details className="guide-details">
              <summary>Read step-by-step guide <span aria-hidden="true">＋</span></summary>
              <div className="guide-content">
                <h4>Steps</h4><ol>{guide.steps.map((step, i) => <li key={i}>{step}</li>)}</ol>
                <h4>Helpful tips</h4><ul>{guide.tips.map((tip, i) => <li key={i}>{tip}</li>)}</ul>
                {guide.links && <><h4>Trusted resources</h4><ul className="guide-links">{guide.links.map((link) => <li key={link.href}><a href={link.href} target="_blank" rel="noreferrer">{link.label} ↗</a></li>)}</ul></>}
              </div>
            </details>
          </article>)}</div>}
      </section>
      <section className="guides-integrity"><b>A note on academic integrity</b><p>Use these guides to learn and improve your own work. Follow your institution’s rules, obtain approvals before collecting data, cite sources honestly and verify all information before submission. ProjectHQ supports learning and responsible academic progress; students remain the authors of their assessed work.</p></section>
      <footer className="foot"><span>© {new Date().getFullYear()} ProjectHQ · Student Knowledge Hub</span><span>General resources for all institutions and disciplines.</span></footer>
    </main>
  );
}

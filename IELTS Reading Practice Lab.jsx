import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import {
  Clock, FileText, CheckCircle2, Circle, ChevronRight, ChevronLeft, ArrowRight,
  TrendingUp, Award, Target, X, Check, AlertTriangle, BookOpen, Loader2,
  History as HistoryIcon, Home, RefreshCw, Send, Layers, Sparkles, Eye, ListChecks,
} from "lucide-react";

/* ============================================================
   FONTS (shared visual identity with the Writing lab)
   ============================================================ */
function FontLoader() {
  return (
    <style>{`
      @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap');
      .font-display { font-family: 'Space Grotesk', ui-sans-serif, system-ui, sans-serif; }
      .font-body { font-family: 'Inter', ui-sans-serif, system-ui, sans-serif; }
      .font-data { font-family: 'JetBrains Mono', ui-monospace, monospace; }
    `}</style>
  );
}

/* ============================================================
   HELPERS
   ============================================================ */
function normalize(str) {
  return (str || "")
    .toString()
    .trim()
    .toLowerCase()
    .replace(/[.,!?;:'"]/g, "")
    .replace(/\s+/g, " ");
}

function answerMatches(userAnswer, acceptableAnswers) {
  const u = normalize(userAnswer);
  if (!u) return false;
  return acceptableAnswers.some((a) => normalize(a) === u);
}

// Official-style Academic Reading raw score -> band conversion.
// Cambridge fixes this per test version; individual papers can shift ~1 mark.
const BAND_TABLE = [
  { min: 39, band: 9.0 }, { min: 37, band: 8.5 }, { min: 35, band: 8.0 },
  { min: 33, band: 7.5 }, { min: 30, band: 7.0 }, { min: 27, band: 6.5 },
  { min: 23, band: 6.0 }, { min: 19, band: 5.5 }, { min: 15, band: 5.0 },
  { min: 13, band: 4.5 }, { min: 10, band: 4.0 }, { min: 8, band: 3.5 },
  { min: 6, band: 3.0 }, { min: 4, band: 2.5 }, { min: 0, band: 2.0 },
];
function rawToBand(raw) {
  for (const row of BAND_TABLE) {
    if (raw >= row.min) return row.band;
  }
  return 2.0;
}
function fmtBand(n) {
  return Number(n).toFixed(1);
}
function formatTime(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/* ============================================================
   GRADING — pure, deterministic, no AI call needed
   ============================================================ */
function gradeTest(test, userAnswers) {
  const results = [];
  let raw = 0;
  test.passages.forEach((passage, pIdx) => {
    passage.questionGroups.forEach((group) => {
      group.questions.forEach((q) => {
        const userAnswer = userAnswers[q.id] || "";
        let correct = false;
        let correctDisplay = "";
        if (group.type === "completion" || group.type === "short_answer") {
          correct = answerMatches(userAnswer, q.acceptableAnswers);
          correctDisplay = q.acceptableAnswers[0];
        } else {
          correct = normalize(userAnswer) === normalize(q.correctAnswer);
          correctDisplay = q.correctAnswer;
        }
        if (correct) raw += 1;
        results.push({
          questionId: q.id,
          number: q.number,
          passageIndex: pIdx,
          passageTitle: passage.title,
          type: group.type,
          prompt: q.prompt,
          userAnswer: userAnswer || "(blank)",
          correctAnswer: correctDisplay,
          correct,
        });
      });
    });
  });
  results.sort((a, b) => a.number - b.number);
  return { raw, total: results.length, band: rawToBand(raw), results };
}

function countQuestions(passage) {
  return passage.questionGroups.reduce((s, g) => s + g.questions.length, 0);
}

/* ============================================================
   DATA: READING TEST 1
   ============================================================ */
const TEST1_P1 = {
  id: "t1-p1",
  title: "The History of Chocolate",
  topicArea: "History",
  difficulty: "Easier",
  paragraphs: [
    { label: "A", text: "Long before chocolate appeared as a sweet treat on supermarket shelves, it was a bitter drink reserved for the elite. The cacao tree, Theobroma cacao, is native to the tropical regions of Central and South America, where it was first cultivated by the Olmec civilisation as early as 1500 BCE. Archaeological evidence, including residue found in ancient pottery, suggests that early Mesoamerican societies fermented and ground cacao beans to produce a frothy, spiced beverage rather than the solid confectionery familiar today." },
    { label: "B", text: "The Maya and later the Aztecs inherited and expanded this cacao tradition. For the Aztecs, cacao beans were so highly valued that they were used as a form of currency; a single bean could reportedly purchase a tomato, while a rabbit might cost around thirty. The beverage itself, known as xocolatl, was typically flavoured with chilli, vanilla, and other spices, and was consumed primarily by nobility, warriors, and priests during religious ceremonies. It was believed to have been a gift from the god Quetzalcoatl and was thought to bestow wisdom and strength upon those who drank it." },
    { label: "C", text: "Chocolate's journey to Europe began in the sixteenth century, following Spanish contact with the Aztec Empire. Spanish colonisers brought cacao beans back to Spain, where the drink was gradually adapted to European tastes: chilli was replaced with sugar and cinnamon, producing a sweeter beverage that proved popular among the Spanish aristocracy. For roughly a century, Spain managed to keep chocolate largely a national secret, but by the 1600s knowledge of the drink had spread to France, Italy, and England, where fashionable chocolate houses began to appear alongside coffee houses." },
    { label: "D", text: "The transformation of chocolate from a luxury drink into a solid, mass-produced product did not occur until the nineteenth century, driven largely by advances in manufacturing. In 1828, Dutch chemist Coenraad van Houten patented a press that could extract cocoa butter from roasted cacao beans, leaving behind a fine powder that could be mixed with liquid far more easily than before. This innovation, combined with the discovery that cocoa butter could be recombined with cocoa powder and sugar to create a mouldable paste, paved the way for the first solid chocolate bars, introduced by British company J.S. Fry & Sons in 1847." },
    { label: "E", text: "Today, chocolate is produced and consumed on a vastly larger scale, but this growth has not been without controversy. A significant proportion of the world's cacao is grown in West Africa, particularly Ivory Coast and Ghana, and concerns about child labour and unsustainable farming practices within the industry have prompted calls for greater transparency in cacao sourcing. Fair trade and direct trade certification schemes have emerged in response, aiming to ensure that cacao farmers receive a fairer share of the profits generated by an industry now worth over one hundred billion dollars annually." },
  ],
  questionGroups: [
    {
      type: "tfng",
      instructions: "Do the following statements agree with the information given in the passage? Choose TRUE, FALSE or NOT GIVEN.",
      questions: [
        { id: "t1p1q1", number: 1, prompt: "The Olmec civilisation was the first to cultivate cacao trees.", correctAnswer: "TRUE" },
        { id: "t1p1q2", number: 2, prompt: "The Aztecs used cacao beans exclusively for religious ceremonies.", correctAnswer: "FALSE" },
        { id: "t1p1q3", number: 3, prompt: "Spain successfully kept chocolate secret from other European countries indefinitely.", correctAnswer: "FALSE" },
        { id: "t1p1q4", number: 4, prompt: "Coenraad van Houten's invention made it easier to combine cocoa with liquid.", correctAnswer: "TRUE" },
        { id: "t1p1q5", number: 5, prompt: "J.S. Fry & Sons was a Dutch chocolate company.", correctAnswer: "FALSE" },
        { id: "t1p1q6", number: 6, prompt: "The exact percentage of the world's cacao grown in West Africa today.", correctAnswer: "NOT GIVEN" },
      ],
    },
    {
      type: "mc",
      instructions: "Choose the correct letter, A, B, C or D.",
      questions: [
        { id: "t1p1q7", number: 7, prompt: "According to the passage, early Mesoamerican societies primarily consumed cacao as", options: ["a solid snack", "a spiced beverage", "a form of medicine", "a religious offering only"], correctAnswer: "a spiced beverage" },
        { id: "t1p1q8", number: 8, prompt: "In Aztec society, cacao beans were valued for their use as", options: ["building material", "medicine", "currency", "decoration"], correctAnswer: "currency" },
        { id: "t1p1q9", number: 9, prompt: "What did the Aztecs believe about xocolatl?", options: ["It cured illness", "It was a gift from Quetzalcoatl", "It caused strength to fade", "It was invented by the Maya"], correctAnswer: "It was a gift from Quetzalcoatl" },
        { id: "t1p1q10", number: 10, prompt: "When Spanish colonisers adapted chocolate for European tastes, they replaced chilli with", options: ["vanilla only", "sugar and cinnamon", "coffee", "cocoa butter"], correctAnswer: "sugar and cinnamon" },
        { id: "t1p1q11", number: 11, prompt: "Coenraad van Houten's invention in 1828 was", options: ["a chocolate bar mould", "a cacao roasting oven", "a cocoa butter extraction press", "a sugar refinery"], correctAnswer: "a cocoa butter extraction press" },
        { id: "t1p1q12", number: 12, prompt: "The first solid chocolate bar was introduced by", options: ["Coenraad van Houten", "the Aztecs", "J.S. Fry & Sons", "Spanish colonisers"], correctAnswer: "J.S. Fry & Sons" },
        { id: "t1p1q13", number: 13, prompt: "Concerns about the modern cacao industry mainly relate to", options: ["declining chocolate sales", "child labour and sustainability", "rising sugar prices", "competition from coffee"], correctAnswer: "child labour and sustainability" },
      ],
    },
  ],
};

const TEST1_P2 = {
  id: "t1-p2",
  title: "Urban Bee-Keeping",
  topicArea: "Environment",
  difficulty: "Moderate",
  paragraphs: [
    { label: "A", text: "Over the past two decades, an unlikely agricultural practice has taken root in cities across the world: bee-keeping. Rooftops in New York, balconies in Paris, and community gardens in London now host thousands of hives, reflecting a broader shift in how urban residents relate to food production and environmental stewardship. Proponents argue that cities, counterintuitively, can offer bees a more hospitable environment than the countryside." },
    { label: "B", text: "This claim rests on several factors. Modern agricultural land is frequently dominated by monoculture crops, vast fields planted with a single species, which offer bees a narrow and temporally limited source of nectar and pollen. Urban environments, by contrast, tend to feature a wider variety of flowering plants across parks, gardens, and street trees, blooming at different times throughout the year. Additionally, agricultural land is more likely to be treated with pesticides, particularly neonicotinoids, which research has repeatedly linked to colony collapse disorder, a phenomenon in which the majority of worker bees in a colony disappear, leaving behind a queen and insufficient numbers to sustain the hive." },
    { label: "C", text: "Urban bee-keeping is not without its complications, however. As hive numbers in some cities have grown rapidly, researchers have raised concerns about overcrowding and resource competition, not only among honeybee colonies but between honeybees and native wild bee species. Honeybees, being generalist foragers, can outcompete specialist native pollinators for limited floral resources, potentially threatening biodiversity rather than supporting it. A study conducted in several major European cities found that areas with high densities of managed honeybee hives correlated with reduced sightings of certain wild bee species, though establishing a direct causal relationship remains difficult given the many variables involved in urban ecosystems." },
    { label: "D", text: "City authorities have responded to the popularity of urban apiculture in different ways. Some municipalities actively encourage it through subsidies, training programmes, and permits for public land use, viewing it as a low-cost way to promote environmental awareness and support local food systems. Others have introduced stricter regulations, including hive density limits and mandatory registration, partly in response to concerns raised by residents about allergic reactions and public safety, and partly to address the ecological concerns noted above." },
    { label: "E", text: "For individual bee-keepers, the appeal often extends beyond ecological considerations. Many describe the practice as a source of genuine wellbeing, offering an opportunity to slow down and engage directly with a natural process in an otherwise fast-paced urban setting. Honey harvested from urban hives has also found a niche market, with some restaurants and specialty food shops promoting \"hyper-local\" honey, its flavour shaped by the specific mix of plants growing within a few kilometres of the hive, as a distinctive, terroir-driven product in a similar vein to wine." },
  ],
  questionGroups: [
    {
      type: "matching_heading",
      options: [
        "The wellbeing benefits and commercial value of urban honey",
        "An unexpected claim about the suitability of cities for bees",
        "Concerns about the impact of urban bee-keeping on wild species",
        "Varying regulatory approaches taken by city authorities",
        "Why modern farmland can be a difficult environment for bees",
        "The history of bee-keeping in rural communities",
        "Proposals for international bee-keeping regulations",
      ],
      questions: [
        { id: "t1p2q14", number: 14, prompt: "Paragraph A", correctAnswer: "ii" },
        { id: "t1p2q15", number: 15, prompt: "Paragraph B", correctAnswer: "v" },
        { id: "t1p2q16", number: 16, prompt: "Paragraph C", correctAnswer: "iii" },
        { id: "t1p2q17", number: 17, prompt: "Paragraph D", correctAnswer: "iv" },
        { id: "t1p2q18", number: 18, prompt: "Paragraph E", correctAnswer: "i" },
      ],
    },
    {
      type: "mc",
      instructions: "Choose the correct letter, A, B, C or D.",
      questions: [
        { id: "t1p2q19", number: 19, prompt: "According to the passage, monoculture farming is problematic for bees because it", options: ["uses too much land", "offers a limited variety of food sources", "attracts too many pollinators", "requires expensive equipment"], correctAnswer: "offers a limited variety of food sources" },
        { id: "t1p2q20", number: 20, prompt: "Colony collapse disorder refers to", options: ["bees building hives in cities", "worker bees disappearing from a colony", "queens refusing to lay eggs", "bees swarming public spaces"], correctAnswer: "worker bees disappearing from a colony" },
        { id: "t1p2q21", number: 21, prompt: "The European study mentioned in the passage found that high hive density was linked to", options: ["increased wild bee sightings", "reduced wild bee sightings", "higher honey yields", "more allergic reactions"], correctAnswer: "reduced wild bee sightings" },
        { id: "t1p2q22", number: 22, prompt: "Some cities have introduced hive density limits partly because of", options: ["a shortage of honey", "resident concerns about safety", "a decline in bee-keeper numbers", "high costs of urban land"], correctAnswer: "resident concerns about safety" },
        { id: "t1p2q23", number: 23, prompt: "For many bee-keepers, urban bee-keeping provides", options: ["a significant source of income", "a sense of wellbeing", "an escape from city life entirely", "a way to avoid gardening"], correctAnswer: "a sense of wellbeing" },
      ],
    },
    {
      type: "completion",
      instructions: "Complete the sentences below. Choose NO MORE THAN TWO WORDS from the passage for each answer.",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t1p2q24", number: 24, prompt: "Bees such as honeybees, which forage from many different plant types, are described as ______ foragers.", acceptableAnswers: ["generalist"] },
        { id: "t1p2q25", number: 25, prompt: "The specific taste of hyper-local honey, shaped by nearby plants, is compared to the concept of ______ in wine.", acceptableAnswers: ["terroir"] },
        { id: "t1p2q26", number: 26, prompt: "Pesticides known as ______ have been linked to colony collapse disorder.", acceptableAnswers: ["neonicotinoids"] },
      ],
    },
  ],
};

const TEST1_P3 = {
  id: "t1-p3",
  title: "The Neuroscience of Memory Formation",
  topicArea: "Science",
  difficulty: "Harder",
  paragraphs: [
    { label: "A", text: "Memory has long fascinated scientists and philosophers alike, yet it was not until the latter half of the twentieth century that researchers began to develop a detailed understanding of its biological underpinnings. Central to this understanding is the hippocampus, a seahorse-shaped structure located within the brain's temporal lobe, which plays an indispensable role in the formation of new long-term memories, particularly those relating to facts and events, known collectively as declarative memory." },
    { label: "B", text: "The case of Henry Molaison, known for decades in scientific literature only as \"H.M.\" to protect his privacy, proved instrumental in establishing this link. In 1953, Molaison underwent experimental surgery to remove tissue from both temporal lobes, including most of his hippocampi, as a treatment for severe epilepsy. While the surgery successfully reduced his seizures, it left him with a profound and permanent inability to form new declarative memories, a condition known as anterograde amnesia. Remarkably, Molaison could still learn new physical skills, such as tracing a shape while viewing it only in a mirror, and his performance improved with practice even though he had no conscious memory of having practised before. This dissociation revealed that different types of memory, declarative and procedural, rely on distinct neural systems." },
    { label: "C", text: "Subsequent research has revealed that memory formation is not a single, instantaneous event but rather a gradual process known as consolidation. Immediately after an experience, a memory exists in a fragile state, susceptible to disruption or loss. Over subsequent hours, and indeed years, the memory is thought to be progressively stabilised through a process involving communication between the hippocampus and regions of the neocortex, where long-term memories are believed to eventually be stored more permanently. This theory helps explain why patients with hippocampal damage often retain memories from their distant past while losing the ability to recall recent events; older memories, having already undergone extensive consolidation, may become less dependent on the hippocampus over time." },
    { label: "D", text: "Sleep appears to play a particularly significant role in this consolidation process. Studies employing electroencephalography have observed that patterns of neural activity recorded during a learning task are often \"replayed\" in the hippocampus during subsequent sleep, particularly during slow-wave sleep, at a compressed timescale. This replay is thought to facilitate the transfer of information from the hippocampus to the neocortex, effectively rehearsing the memory in the absence of conscious awareness. Experiments in which sleep is disrupted immediately after learning have consistently shown impaired memory retention compared to conditions of undisturbed sleep, lending further support to this model." },
    { label: "E", text: "Despite considerable progress, significant questions remain unresolved. Researchers continue to debate the precise mechanisms by which memories are ultimately stored in the neocortex, and the extent to which the hippocampus remains involved in retrieving very old memories is a matter of ongoing dispute between competing theoretical models. Advances in neuroimaging techniques continue to refine these models, but a complete account of how the brain transforms fleeting experience into stable, retrievable memory remains, for now, an open and active area of investigation." },
  ],
  questionGroups: [
    {
      type: "matching_ending",
      instructions: "Complete each sentence with the correct ending, A–H, below.",
      options: [
        "has not yet been reached by researchers.",
        "the hippocampus was not clearly linked to memory formation.",
        "consolidation.",
        "procedural and declarative memory rely on separate brain systems.",
        "they have already undergone extensive consolidation.",
        "reactivation of patterns formed during learning.",
        "is a process that happens instantly.",
        "was proposed before any brain scanning technology existed.",
      ],
      questions: [
        { id: "t1p3q27", number: 27, prompt: "Before the case of H.M. was studied,", correctAnswer: "the hippocampus was not clearly linked to memory formation." },
        { id: "t1p3q28", number: 28, prompt: "H.M.'s surgery indicated that", correctAnswer: "procedural and declarative memory rely on separate brain systems." },
        { id: "t1p3q29", number: 29, prompt: "The gradual stabilisation of memories over time is known as", correctAnswer: "consolidation." },
        { id: "t1p3q30", number: 30, prompt: "Older memories may be less dependent on the hippocampus because", correctAnswer: "they have already undergone extensive consolidation." },
        { id: "t1p3q31", number: 31, prompt: "Sleep may support memory consolidation through", correctAnswer: "reactivation of patterns formed during learning." },
        { id: "t1p3q32", number: 32, prompt: "Full agreement about how memories are stored in the neocortex", correctAnswer: "has not yet been reached by researchers." },
      ],
    },
    {
      type: "completion",
      instructions: "Complete the summary below. Choose NO MORE THAN TWO WORDS from the passage for each answer.",
      wordLimit: "NO MORE THAN TWO WORDS",
      summaryTitle: "Memory research and the case of H.M.",
      summaryTemplate: "Research into memory has been shaped significantly by clinical case studies. The patient known as H.M. underwent surgery to treat (33)______, which removed most of his hippocampi and left him with (34)______, an inability to form new declarative memories. However, his (35)______ memory remained intact, showing that different memory types depend on different brain systems. Scientists now understand memory formation as a gradual process called consolidation, in which memories move from the (36)______ to the neocortex over time. This process appears to be supported by (37)______, especially slow-wave sleep, during which earlier neural activity is (38)______ in a compressed form. Researchers continue to investigate how memories are ultimately stored, and the exact role of the (39)______ in recalling very old memories remains disputed. Ongoing improvements in (40)______ continue to inform these investigations.",
      questions: [
        { id: "t1p3q33", number: 33, acceptableAnswers: ["epilepsy"] },
        { id: "t1p3q34", number: 34, acceptableAnswers: ["anterograde amnesia"] },
        { id: "t1p3q35", number: 35, acceptableAnswers: ["procedural"] },
        { id: "t1p3q36", number: 36, acceptableAnswers: ["hippocampus", "the hippocampus"] },
        { id: "t1p3q37", number: 37, acceptableAnswers: ["sleep"] },
        { id: "t1p3q38", number: 38, acceptableAnswers: ["replayed", "replay"] },
        { id: "t1p3q39", number: 39, acceptableAnswers: ["hippocampus", "the hippocampus"] },
        { id: "t1p3q40", number: 40, acceptableAnswers: ["neuroimaging", "neuroimaging techniques"] },
      ],
    },
  ],
};

const READING_TEST_1 = { id: "rtest-1", number: 1, passages: [TEST1_P1, TEST1_P2, TEST1_P3] };

/* ============================================================
   DATA: READING TEST 2
   ============================================================ */
const TEST2_P1 = {
  id: "t2-p1",
  title: "The Rise of Street Food Culture",
  topicArea: "Society",
  difficulty: "Easier",
  paragraphs: [
    { label: "A", text: "Street food, once regarded in many Western cities as a lesser alternative to restaurant dining, has undergone a remarkable transformation in status over the past fifteen years. What was once associated primarily with quick, inexpensive meals eaten on the move is now frequently celebrated by food critics, chefs, and tourists alike as a legitimate and often innovative culinary category in its own right." },
    { label: "B", text: "Historically, street food has existed in most cultures for centuries, if not millennia, providing affordable meals for urban workers who lacked the time or money for formal dining. In cities such as Bangkok, Mexico City, and Mumbai, street vendors have long formed an essential part of the urban food economy, offering specialised dishes passed down through generations of the same family. In many of these cities, certain street food stalls have earned prestigious culinary recognition, including, in a few notable cases, Michelin stars, a distinction traditionally reserved for formal restaurants." },
    { label: "C", text: "Several factors have contributed to street food's growing popularity in cities where it was previously less prominent. Rising costs associated with opening a traditional restaurant, including rent, staffing, and licensing, have prompted many young chefs to instead launch food trucks or market stalls, which require significantly lower upfront investment while still allowing for creative culinary expression. Social media has also played a considerable role, enabling small vendors to build a following and attract customers through word-of-mouth and visually appealing photographs, without the marketing budgets typically required by established restaurants." },
    { label: "D", text: "Municipal governments have responded to this shift with a mixture of encouragement and regulation. Many cities have introduced designated food truck zones or licensed night markets, recognising the potential for street food to boost tourism and local economies. At the same time, stricter hygiene inspections and permit requirements have been introduced in various jurisdictions, partly in response to public health concerns and partly due to pressure from established restaurant owners who argue that mobile vendors operate under less stringent regulatory burdens." },
    { label: "E", text: "Despite its rise in popularity, street food's future in some cities remains uncertain. Rising commercial rents have, in certain locations, made even the reduced overheads of a food stall increasingly difficult to sustain, while newer vendors report growing competition for prime, high-footfall locations. Nonetheless, advocates argue that street food's inherent adaptability, low barriers to entry, and close connection to local culinary tradition make it likely to remain a fixture of urban life for the foreseeable future, even as the specific economic pressures it faces continue to evolve." },
  ],
  questionGroups: [
    {
      type: "tfng",
      instructions: "Do the following statements agree with the information given in the passage? Choose TRUE, FALSE or NOT GIVEN.",
      questions: [
        { id: "t2p1q1", number: 1, prompt: "Street food was traditionally seen as inferior to restaurant food in many Western cities.", correctAnswer: "TRUE" },
        { id: "t2p1q2", number: 2, prompt: "Street food is a relatively recent phenomenon in most cultures.", correctAnswer: "FALSE" },
        { id: "t2p1q3", number: 3, prompt: "Some street food stalls have received Michelin stars.", correctAnswer: "TRUE" },
        { id: "t2p1q4", number: 4, prompt: "Opening a food truck typically costs more than opening a traditional restaurant.", correctAnswer: "FALSE" },
        { id: "t2p1q5", number: 5, prompt: "All cities have introduced designated food truck zones.", correctAnswer: "NOT GIVEN" },
        { id: "t2p1q6", number: 6, prompt: "Established restaurant owners have complained about regulatory differences affecting mobile vendors.", correctAnswer: "TRUE" },
      ],
    },
    {
      type: "mc",
      instructions: "Choose the correct letter, A, B, C or D.",
      questions: [
        { id: "t2p1q7", number: 7, prompt: "According to the passage, street food in cities like Bangkok and Mumbai has traditionally provided", options: ["entertainment for tourists", "affordable meals for urban workers", "training for new chefs", "income only for foreign investors"], correctAnswer: "affordable meals for urban workers" },
        { id: "t2p1q8", number: 8, prompt: "What role has social media played in street food's growth?", options: ["It has increased licensing costs", "It has helped vendors attract customers without big marketing budgets", "It has replaced the need for good food", "It has discouraged food trucks"], correctAnswer: "It has helped vendors attract customers without big marketing budgets" },
        { id: "t2p1q9", number: 9, prompt: "Why have some cities introduced stricter hygiene inspections for street vendors?", options: ["Vendors requested them", "Restaurant owners protested and public health concerns arose", "Street food declined in popularity", "Food trucks were banned"], correctAnswer: "Restaurant owners protested and public health concerns arose" },
        { id: "t2p1q10", number: 10, prompt: "What challenge do newer street food vendors face, according to the passage?", options: ["Lack of interest from customers", "Competition for good locations", "Inability to use social media", "Excessive government support"], correctAnswer: "Competition for good locations" },
        { id: "t2p1q11", number: 11, prompt: "The passage suggests that street food's adaptability and low costs mean it will", options: ["disappear within a decade", "likely remain part of urban life", "be replaced entirely by restaurants", "only survive in Asian cities"], correctAnswer: "likely remain part of urban life" },
        { id: "t2p1q12", number: 12, prompt: "Rising restaurant costs mentioned in the passage include", options: ["rent, staffing, and licensing", "transportation and marketing only", "food ingredients alone", "insurance and taxes only"], correctAnswer: "rent, staffing, and licensing" },
        { id: "t2p1q13", number: 13, prompt: "The passage indicates that some street food vendors' businesses are passed down", options: ["to strangers", "through generations of the same family", "to restaurant chains", "to government agencies"], correctAnswer: "through generations of the same family" },
      ],
    },
  ],
};

const TEST2_P2 = {
  id: "t2-p2",
  title: "Renewable Energy Storage Solutions",
  topicArea: "Technology",
  difficulty: "Moderate",
  paragraphs: [
    { label: "A", text: "As renewable energy sources such as wind and solar power have become increasingly central to national electricity grids, a persistent challenge has grown correspondingly more pressing: these sources are inherently intermittent, generating electricity only when the wind blows or the sun shines. Without effective means of storing surplus energy generated during periods of high production for use during periods of low production, grids reliant on renewables risk instability, price volatility, and in extreme cases, blackouts." },
    { label: "B", text: "Lithium-ion batteries, already familiar from smartphones and electric vehicles, currently dominate the grid-scale storage market. Their appeal lies in relatively high energy density, falling production costs, and a manufacturing supply chain that has matured considerably over the past decade. However, lithium-ion technology is not without drawbacks at grid scale: batteries degrade over repeated charge cycles, lithium extraction raises environmental and geopolitical concerns, and the technology is generally better suited to storing energy for hours rather than the days or weeks sometimes required to smooth out seasonal fluctuations in renewable output." },
    { label: "C", text: "Pumped hydro storage represents an older, and in terms of total global capacity, still dominant storage technology. The method involves pumping water uphill into a reservoir when excess electricity is available, then releasing it downhill through turbines to generate electricity when demand rises. While remarkably efficient and capable of storing large quantities of energy for extended periods, pumped hydro is heavily constrained by geography, requiring specific elevation differences and substantial land and water resources that are simply unavailable in many regions." },
    { label: "D", text: "In response to these respective limitations, researchers have pursued a range of alternative storage technologies. Compressed air energy storage involves using surplus electricity to compress air into underground caverns or containers, later releasing it to drive turbines. Flow batteries, which store energy in liquid electrolytes held in external tanks, offer the theoretical advantage of scaling storage capacity independently of power output, though the technology remains less commercially mature and more expensive than lithium-ion alternatives. Meanwhile, green hydrogen, produced by using surplus renewable electricity to split water into hydrogen and oxygen, has attracted considerable investment as a potential solution for long-duration, seasonal storage, despite ongoing questions about the overall efficiency of the conversion process." },
    { label: "E", text: "No single storage technology appears likely to dominate every application. Instead, energy analysts increasingly anticipate a diversified storage landscape, in which different technologies are deployed according to their specific strengths: batteries for short-duration, high-frequency demands; pumped hydro where geography permits; and emerging technologies such as hydrogen for longer-duration, seasonal storage needs. This diversification, while adding complexity to grid management, is widely regarded as a more resilient approach than reliance on any single storage method." },
  ],
  questionGroups: [
    {
      type: "matching_heading",
      options: [
        "Why the growth of wind and solar power creates a storage challenge",
        "The advantages and limitations of the most widely used battery type",
        "A storage method that depends heavily on local geography",
        "A range of newer technologies under development",
        "Why a mix of different storage methods is likely in future",
        "The environmental cost of manufacturing solar panels",
        "Government subsidies for renewable energy storage",
      ],
      questions: [
        { id: "t2p2q14", number: 14, prompt: "Paragraph A", correctAnswer: "i" },
        { id: "t2p2q15", number: 15, prompt: "Paragraph B", correctAnswer: "ii" },
        { id: "t2p2q16", number: 16, prompt: "Paragraph C", correctAnswer: "iii" },
        { id: "t2p2q17", number: 17, prompt: "Paragraph D", correctAnswer: "iv" },
        { id: "t2p2q18", number: 18, prompt: "Paragraph E", correctAnswer: "v" },
      ],
    },
    {
      type: "completion",
      instructions: "Complete the sentences below. Choose NO MORE THAN TWO WORDS from the passage for each answer.",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t2p2q19", number: 19, prompt: "Wind and solar power are described as ______ because they don't generate electricity constantly.", acceptableAnswers: ["intermittent"] },
        { id: "t2p2q20", number: 20, prompt: "______ batteries currently dominate the grid-scale storage market.", acceptableAnswers: ["lithium-ion", "lithium ion"] },
        { id: "t2p2q21", number: 21, prompt: "Pumped hydro works by pumping water into a ______ when surplus electricity is available.", acceptableAnswers: ["reservoir"] },
        { id: "t2p2q22", number: 22, prompt: "Flow batteries store energy in liquid ______ held in external tanks.", acceptableAnswers: ["electrolytes"] },
        { id: "t2p2q23", number: 23, prompt: "Green hydrogen is produced by splitting water into hydrogen and ______.", acceptableAnswers: ["oxygen"] },
        { id: "t2p2q24", number: 24, prompt: "Energy analysts expect future grids to rely on a ______ storage landscape rather than one dominant technology.", acceptableAnswers: ["diversified"] },
        { id: "t2p2q25", number: 25, prompt: "Pumped hydro requires specific ______ differences to work effectively.", acceptableAnswers: ["elevation"] },
        { id: "t2p2q26", number: 26, prompt: "Batteries are generally better suited to storing energy for hours rather than ______ or weeks.", acceptableAnswers: ["days"] },
      ],
    },
  ],
};

const TEST2_P3 = {
  id: "t2-p3",
  title: "Cognitive Biases in Decision-Making",
  topicArea: "Psychology",
  difficulty: "Harder",
  paragraphs: [
    { label: "A", text: "Human beings like to think of themselves as rational decision-makers, weighing evidence carefully before arriving at conclusions. Decades of research in behavioural psychology and economics, however, have revealed that judgment is routinely and predictably distorted by cognitive biases, systematic patterns of deviation from purely rational thought that occur even among highly educated individuals fully capable, in principle, of reasoning correctly." },
    { label: "B", text: "One of the most extensively studied of these biases is confirmation bias, the tendency to search for, interpret, and recall information in ways that confirm one's pre-existing beliefs while disregarding or downplaying contradictory evidence. Confirmation bias helps explain, among other phenomena, why individuals exposed to identical factual information often emerge with more entrenched, rather than more moderate, opinions, particularly on contentious political or social issues. Rather than updating beliefs in light of new evidence, individuals frequently interpret ambiguous information as further support for views they already hold." },
    { label: "C", text: "Closely related is anchoring bias, in which an individual's judgment is disproportionately influenced by an initial piece of information encountered, the \"anchor\", even when that information is arbitrary or irrelevant to the decision at hand. In a now-famous experiment, participants were asked to spin a wheel rigged to land on either a low or high number before estimating the percentage of African nations in the United Nations; those who spun the higher number consistently produced higher estimates, despite the number from the wheel having no logical connection whatsoever to the question posed." },
    { label: "D", text: "Availability bias represents a further significant source of distorted judgment, referring to the tendency to overestimate the likelihood of events that come to mind easily, often because they are vivid, recent, or heavily covered by media. This bias helps account for the common phenomenon of individuals overestimating the probability of dramatic but statistically rare events, such as plane crashes or shark attacks, while underestimating more mundane but statistically far more probable risks, such as heart disease or road traffic accidents, which receive comparatively less dramatic media coverage." },
    { label: "E", text: "Awareness of cognitive biases has, perhaps unsurprisingly, become increasingly influential in fields ranging from public policy to marketing and financial regulation. So-called \"nudge\" theory, for instance, applies insights from behavioural science to design choice environments, such as automatically enrolling employees in pension schemes with the option to opt out, that account for and work with predictable human biases rather than assuming purely rational behaviour. Critics of this approach, however, caution that deliberately leveraging cognitive biases, even toward ostensibly beneficial ends, raises legitimate ethical questions about autonomy and manipulation that policymakers cannot responsibly ignore." },
  ],
  questionGroups: [
    {
      type: "ynng",
      instructions: "Do the following statements agree with the claims of the writer? Choose YES, NO or NOT GIVEN.",
      questions: [
        { id: "t2p3q27", number: 27, prompt: "Even highly educated individuals are affected by cognitive biases.", correctAnswer: "YES" },
        { id: "t2p3q28", number: 28, prompt: "Confirmation bias usually causes people to moderate their opinions after seeing new evidence.", correctAnswer: "NO" },
        { id: "t2p3q29", number: 29, prompt: "The wheel-spinning experiment proved that anchoring only affects uneducated participants.", correctAnswer: "NOT GIVEN" },
        { id: "t2p3q30", number: 30, prompt: "Availability bias can cause people to misjudge the relative risk of rare versus common dangers.", correctAnswer: "YES" },
        { id: "t2p3q31", number: 31, prompt: "Nudge theory assumes that human beings behave in a purely rational way.", correctAnswer: "NO" },
        { id: "t2p3q32", number: 32, prompt: "All policymakers agree that nudge theory is ethically acceptable.", correctAnswer: "NOT GIVEN" },
      ],
    },
    {
      type: "short_answer",
      instructions: "Answer the questions below. Choose NO MORE THAN THREE WORDS from the passage for each answer.",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t2p3q33", number: 33, prompt: "What term describes systematic deviations from rational thought?", acceptableAnswers: ["cognitive biases"] },
        { id: "t2p3q34", number: 34, prompt: "What is the name of the bias where an initial piece of information disproportionately influences later judgment?", acceptableAnswers: ["anchoring bias", "anchoring"] },
        { id: "t2p3q35", number: 35, prompt: "In the wheel experiment, what were participants estimating after seeing the number?", acceptableAnswers: ["percentage of African nations", "percentage of african nations in the united nations"] },
        { id: "t2p3q36", number: 36, prompt: "What example of an automatic policy design does the passage give for nudge theory?", acceptableAnswers: ["pension schemes", "enrolling employees in pension schemes"] },
      ],
    },
    {
      type: "completion",
      instructions: "Complete the summary below. Choose ONE WORD ONLY from the passage for each answer.",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "How biases distort judgment",
      summaryTemplate: "Behavioural research shows that judgment is often distorted by predictable (37)______. One such bias, called confirmation bias, leads people to favour information that supports their existing (38)______. Another, anchoring bias, shows that irrelevant numbers can still affect people's (39)______. A third bias, availability bias, causes people to overestimate risks that are vivid or heavily covered by the (40)______.",
      questions: [
        { id: "t2p3q37", number: 37, acceptableAnswers: ["biases"] },
        { id: "t2p3q38", number: 38, acceptableAnswers: ["beliefs"] },
        { id: "t2p3q39", number: 39, acceptableAnswers: ["estimates"] },
        { id: "t2p3q40", number: 40, acceptableAnswers: ["media"] },
      ],
    },
  ],
};

const READING_TEST_2 = { id: "rtest-2", number: 2, passages: [TEST2_P1, TEST2_P2, TEST2_P3] };

/* ============================================================
   DATA: READING TEST 3
   ============================================================ */
const TEST3_P1 = {
  id: "t3-p1",
  title: "The Migration Patterns of Monarch Butterflies",
  topicArea: "Biology",
  difficulty: "Easier",
  paragraphs: [
    { label: "A", text: "Each autumn, millions of monarch butterflies native to eastern North America undertake one of the most extraordinary migrations in the insect world, travelling as far as 4,500 kilometres from southern Canada and the northern United States to overwintering sites in the oyamel fir forests of central Mexico. What makes this journey particularly remarkable is that no single butterfly completes the round trip; the migration spans four or five generations, with individuals that have never previously visited Mexico somehow navigating to the same forested mountains their distant ancestors occupied the previous winter." },
    { label: "B", text: "Scientists have proposed several explanations for how monarchs achieve this feat of navigation without prior experience of the route. Research suggests that monarchs use a \"time-compensated sun compass\", combining the position of the sun with an internal circadian clock located in their antennae to maintain a consistent southward heading. Some evidence also indicates that monarchs may be sensitive to the Earth's magnetic field, providing a backup navigational system on overcast days when the sun is not visible." },
    { label: "C", text: "Upon arrival in Mexico, monarchs cluster together in extraordinarily dense colonies, sometimes numbering in the millions, on the branches of oyamel fir trees, where the specific microclimate, cool but not freezing, helps them conserve energy through the winter months. In spring, these same butterflies begin the journey northward, laying eggs on milkweed plants, the only food source their caterpillars can eat, before dying. It is their offspring, and often their offspring's offspring, that will eventually complete the return journey to Canada." },
    { label: "D", text: "In recent decades, monarch populations have declined significantly, with some estimates suggesting a drop of over eighty percent in the eastern population since the 1990s. Researchers attribute this decline to several interconnected factors, including the widespread loss of milkweed habitat due to agricultural herbicide use, deforestation at Mexican overwintering sites, and climate change, which may be disrupting the precise environmental cues monarchs rely on for timing their migration." },
    { label: "E", text: "Conservation efforts are now underway across all three countries the monarch's migratory range spans: Canada, the United States, and Mexico. These include habitat restoration projects encouraging the planting of milkweed and native nectar plants along the migration corridor, stricter protections for the Mexican overwintering forests, which were designated a UNESCO World Heritage Site in 2008, and citizen science programmes that enlist members of the public to tag and track individual butterflies, contributing valuable data to ongoing research." },
  ],
  questionGroups: [
    {
      type: "tfng",
      instructions: "Do the following statements agree with the information given in the passage? Choose TRUE, FALSE or NOT GIVEN.",
      questions: [
        { id: "t3p1q1", number: 1, prompt: "A single monarch butterfly completes the entire round-trip migration.", correctAnswer: "FALSE" },
        { id: "t3p1q2", number: 2, prompt: "Monarchs may use both the sun and the Earth's magnetic field to navigate.", correctAnswer: "TRUE" },
        { id: "t3p1q3", number: 3, prompt: "Monarch caterpillars can eat a wide variety of plant species.", correctAnswer: "FALSE" },
        { id: "t3p1q4", number: 4, prompt: "The decline in monarch populations is due to a single clear cause.", correctAnswer: "FALSE" },
        { id: "t3p1q5", number: 5, prompt: "The Mexican overwintering forests became a UNESCO World Heritage Site before 2008.", correctAnswer: "FALSE" },
        { id: "t3p1q6", number: 6, prompt: "Citizen science programmes involve members of the public tracking butterflies.", correctAnswer: "TRUE" },
      ],
    },
    {
      type: "mc",
      instructions: "Choose the correct letter, A, B, C or D.",
      questions: [
        { id: "t3p1q7", number: 7, prompt: "How far can monarch migration journeys extend?", options: ["450 km", "1,500 km", "4,500 km", "10,000 km"], correctAnswer: "4,500 km" },
        { id: "t3p1q8", number: 8, prompt: "The monarch migration is unusual because", options: ["it happens twice a year", "it spans multiple generations", "only males migrate", "it occurs only in spring"], correctAnswer: "it spans multiple generations" },
        { id: "t3p1q9", number: 9, prompt: "The \"time-compensated sun compass\" combines the sun's position with", options: ["wing patterns", "an internal circadian clock", "wind direction", "magnetic sensors in the wings"], correctAnswer: "an internal circadian clock" },
        { id: "t3p1q10", number: 10, prompt: "Where do monarchs cluster upon reaching Mexico?", options: ["In open fields", "On oyamel fir trees", "Near rivers", "In agricultural land"], correctAnswer: "On oyamel fir trees" },
        { id: "t3p1q11", number: 11, prompt: "Since the 1990s, the eastern monarch population has dropped by approximately", options: ["20%", "50%", "over 80%", "100%"], correctAnswer: "over 80%" },
        { id: "t3p1q12", number: 12, prompt: "One cause of milkweed habitat loss mentioned in the passage is", options: ["tourism", "agricultural herbicide use", "monarch overpopulation", "forest fires"], correctAnswer: "agricultural herbicide use" },
        { id: "t3p1q13", number: 13, prompt: "Conservation efforts described in the passage involve", options: ["only Mexico", "only Canada and the US", "all three countries in the migratory range", "international zoos"], correctAnswer: "all three countries in the migratory range" },
      ],
    },
  ],
};

const TEST3_P2 = {
  id: "t3-p2",
  title: "The Economics of Fast Fashion",
  topicArea: "Economics",
  difficulty: "Moderate",
  paragraphs: [
    { label: "A", text: "The term \"fast fashion\" refers to a retail model characterised by the rapid production of inexpensive clothing, closely mirroring current runway trends, and made available to consumers within a matter of weeks rather than the traditional seasonal cycles that once governed the fashion industry. Where a mid-twentieth-century clothing brand might have released two main collections per year, some contemporary fast fashion retailers introduce new items on a near-weekly, sometimes even daily, basis." },
    { label: "B", text: "This business model relies on a combination of factors to remain profitable despite extremely low prices. Streamlined global supply chains, heavily concentrated in countries with comparatively low labour costs, allow garments to be manufactured and shipped to market rapidly. Data analytics, drawing on real-time sales figures and social media trends, enable retailers to identify and replicate popular styles with remarkable speed, minimising the financial risk associated with producing items that ultimately fail to sell. Economies of scale, achieved through enormous production volumes, further reduce per-unit costs." },
    { label: "C", text: "The environmental and social costs of this model, however, have attracted growing scrutiny. The fashion industry as a whole is estimated to be responsible for a significant proportion of global carbon emissions, and fast fashion's emphasis on rapid, high-volume production has been identified as a particularly significant contributor. Textile waste has grown correspondingly, with a substantial percentage of fast fashion garments reportedly discarded within a year of purchase, frequently ending up in landfill given that many synthetic fabrics used are not readily biodegradable. Labour conditions in garment-producing regions have also drawn sustained criticism, with numerous reports documenting low wages, excessive working hours, and inadequate workplace safety standards." },
    { label: "D", text: "In response to mounting criticism, a competing model has gained increasing traction: \"slow fashion\". This approach emphasises higher-quality garments, produced in smaller quantities, often using more sustainable materials and manufacturing processes, and intended to remain in use for considerably longer than a typical fast fashion item. Advocates of slow fashion argue that, while individual garments cost more upfront, the higher per-wear value ultimately represents better economic as well as environmental value for consumers, though this argument depends considerably on consumers actually retaining and wearing garments for extended periods rather than continuing to purchase new items frequently regardless of price point." },
    { label: "E", text: "Some fast fashion retailers have responded to criticism by introducing clothing recycling programmes, using recycled materials in a portion of their products, or publishing sustainability reports detailing their environmental impact. Critics, however, frequently characterise these measures as a form of \"greenwashing\", superficial gestures designed primarily to improve public perception rather than substantially altering the fundamentally resource-intensive nature of the underlying business model. Whether meaningful reform of the fast fashion industry is achievable while preserving its core low-cost, high-volume structure remains a matter of considerable debate among industry analysts, environmental campaigners, and consumers alike." },
  ],
  questionGroups: [
    {
      type: "matching_heading",
      options: [
        "How fast fashion retailers keep production costs down",
        "The environmental and labour costs behind cheap clothing",
        "A rival approach based on quality over quantity",
        "Comparing the pace of clothing production, then and now",
        "Doubts about the sincerity of retailers' sustainability claims",
        "The invention of synthetic fabrics",
        "Consumer boycotts of fast fashion brands",
      ],
      questions: [
        { id: "t3p2q14", number: 14, prompt: "Paragraph A", correctAnswer: "iv" },
        { id: "t3p2q15", number: 15, prompt: "Paragraph B", correctAnswer: "i" },
        { id: "t3p2q16", number: 16, prompt: "Paragraph C", correctAnswer: "ii" },
        { id: "t3p2q17", number: 17, prompt: "Paragraph D", correctAnswer: "iii" },
        { id: "t3p2q18", number: 18, prompt: "Paragraph E", correctAnswer: "v" },
      ],
    },
    {
      type: "completion",
      instructions: "Complete the sentences below. Choose NO MORE THAN TWO WORDS from the passage for each answer.",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t3p2q19", number: 19, prompt: "Fast fashion retailers use ______ to identify and replicate popular styles quickly.", acceptableAnswers: ["data analytics"] },
        { id: "t3p2q20", number: 20, prompt: "Large production volumes create ______, which reduce the cost of each item.", acceptableAnswers: ["economies of scale"] },
        { id: "t3p2q21", number: 21, prompt: "A significant proportion of fast fashion garments are discarded within a ______ of purchase.", acceptableAnswers: ["year"] },
        { id: "t3p2q22", number: 22, prompt: "Many synthetic fabrics used in fast fashion are not readily ______.", acceptableAnswers: ["biodegradable"] },
        { id: "t3p2q23", number: 23, prompt: "The alternative model emphasising quality and sustainability is known as ______ fashion.", acceptableAnswers: ["slow"] },
        { id: "t3p2q24", number: 24, prompt: "Advocates of the alternative model argue garments offer better ______ over their lifetime.", acceptableAnswers: ["value", "per-wear value"] },
        { id: "t3p2q25", number: 25, prompt: "Some retailers have introduced clothing ______ programmes in response to criticism.", acceptableAnswers: ["recycling"] },
        { id: "t3p2q26", number: 26, prompt: "Critics describe superficial sustainability efforts as a form of ______.", acceptableAnswers: ["greenwashing"] },
      ],
    },
  ],
};

const TEST3_P3 = {
  id: "t3-p3",
  title: "Archaeological Evidence of Ancient Trade Routes",
  topicArea: "Archaeology",
  difficulty: "Harder",
  paragraphs: [
    { label: "A", text: "For much of the twentieth century, archaeologists studying early civilisations tended to characterise ancient societies as largely self-sufficient and geographically isolated, with long-distance trade regarded as a marginal, occasional activity rather than a defining feature of ancient economic life. Advances in archaeological science over the past several decades, however, have substantially revised this picture, revealing extensive and surprisingly sophisticated trade networks connecting civilisations separated by thousands of kilometres far earlier than previously assumed." },
    { label: "B", text: "Much of this revised understanding stems from developments in scientific provenancing techniques, methods used to determine the geographic origin of archaeological materials. Isotopic analysis, for instance, examines the ratios of specific chemical isotopes present in materials such as metal, ceramic, or even human bone and teeth, comparing these ratios against known geological signatures from specific regions to identify where a given material likely originated. This technique has proven particularly valuable in tracing the movement of metals such as tin and copper, essential components of bronze, across the ancient world." },
    { label: "C", text: "One particularly striking example concerns the Bronze Age tin trade. Tin, a relatively rare metal required to produce bronze, is not evenly distributed geologically, meaning that Bronze Age civilisations lacking local tin deposits, including several major Mediterranean and Near Eastern powers, necessarily obtained the metal through long-distance trade. Isotopic analysis of bronze artefacts recovered from sites in the eastern Mediterranean has, in some notable cases, been matched to tin ore deposits located as far away as present-day Cornwall in southwestern Britain and Central Asia, implying trade networks spanning thousands of kilometres, likely involving numerous intermediary trading partners along the way." },
    { label: "D", text: "Shipwreck archaeology has provided further compelling evidence of the scale and sophistication of ancient trade. The Uluburun shipwreck, discovered off the coast of modern Turkey and dated to approximately 1300 BCE, contained an extraordinarily diverse cargo, including copper and tin ingots, glass ingots, ivory, ostrich eggshells, and pottery originating from at least seven distinct regions spanning the Mediterranean and Near East. Such findings suggest not merely bilateral trade between neighbouring civilisations but a genuinely interconnected, multi-directional trading system, sometimes described by historians as an early form of globalisation." },
    { label: "E", text: "These findings carry significant implications for how historians understand ancient economic and political relationships. Extensive trade networks would have required not only the physical means of transport but also a degree of political stability, shared systems of value or exchange, and quite possibly diplomatic relationships between distant polities considerably more sophisticated than earlier models of ancient civilisation typically assumed. Some historians now argue that the disruption of these interconnected trade networks, rather than any single localised cause, may have contributed significantly to the wider societal collapse observed across the eastern Mediterranean at the end of the Bronze Age, a period of widespread upheaval that has long puzzled historians." },
  ],
  questionGroups: [
    {
      type: "ynng",
      instructions: "Do the following statements agree with the claims of the writer? Choose YES, NO or NOT GIVEN.",
      questions: [
        { id: "t3p3q27", number: 27, prompt: "Twentieth-century archaeologists generally viewed ancient trade as central to ancient economies.", correctAnswer: "NO" },
        { id: "t3p3q28", number: 28, prompt: "Isotopic analysis can only be used on metal artefacts.", correctAnswer: "NO" },
        { id: "t3p3q29", number: 29, prompt: "All Bronze Age Mediterranean powers had their own local tin deposits.", correctAnswer: "NO" },
        { id: "t3p3q30", number: 30, prompt: "The Uluburun shipwreck's cargo came from a single region.", correctAnswer: "NO" },
        { id: "t3p3q31", number: 31, prompt: "Some historians believe collapsed trade networks may have contributed to Bronze Age societal collapse.", correctAnswer: "YES" },
        { id: "t3p3q32", number: 32, prompt: "Every historian agrees on the exact cause of the Bronze Age collapse.", correctAnswer: "NOT GIVEN" },
      ],
    },
    {
      type: "short_answer",
      instructions: "Answer the questions below. Choose NO MORE THAN THREE WORDS from the passage for each answer.",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t3p3q33", number: 33, prompt: "What technique examines chemical ratios to determine where a material originated?", acceptableAnswers: ["isotopic analysis"] },
        { id: "t3p3q34", number: 34, prompt: "Which metal, essential for making bronze, is the focus of the trade example in paragraph C?", acceptableAnswers: ["tin"] },
        { id: "t3p3q35", number: 35, prompt: "Where was the Uluburun shipwreck discovered?", acceptableAnswers: ["off the coast of turkey", "turkey", "off the coast of modern turkey"] },
        { id: "t3p3q36", number: 36, prompt: "What term do some historians use to describe the interconnected ancient trading system?", acceptableAnswers: ["globalisation", "early globalisation", "an early form of globalisation"] },
      ],
    },
    {
      type: "completion",
      instructions: "Complete the summary below. Choose ONE WORD ONLY from the passage for each answer.",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Rethinking ancient trade",
      summaryTemplate: "Archaeologists once believed early civilisations were largely (37)______ and rarely engaged in long-distance trade. Scientific advances, particularly (38)______ analysis, have shown this view to be incorrect. By comparing chemical signatures, researchers can trace materials like tin back to their geological (39)______, revealing trade networks spanning thousands of kilometres. Evidence from shipwrecks, such as the Uluburun wreck, supports the idea that ancient trade involved multiple regions rather than simple (40)______ exchange between neighbours.",
      questions: [
        { id: "t3p3q37", number: 37, acceptableAnswers: ["isolated", "self-sufficient"] },
        { id: "t3p3q38", number: 38, acceptableAnswers: ["isotopic"] },
        { id: "t3p3q39", number: 39, acceptableAnswers: ["origin", "origins"] },
        { id: "t3p3q40", number: 40, acceptableAnswers: ["bilateral"] },
      ],
    },
  ],
};

const READING_TEST_3 = { id: "rtest-3", number: 3, passages: [TEST3_P1, TEST3_P2, TEST3_P3] };

/* ============================================================
   DATA: READING TEST 4
   ============================================================ */
const TEST4_P1 = {
  id: "t4-p1",
  title: "The History of the Bicycle",
  topicArea: "History",
  difficulty: "Easier",
  paragraphs: [
    { label: "A", text: "The bicycle, now among the most common modes of transport worldwide, has a surprisingly experimental and often impractical early history. The earliest documented precursor, the \"draisine\" or \"running machine\", was invented by German baron Karl von Drais in 1817. This wooden, two-wheeled device had no pedals; riders propelled themselves by pushing their feet against the ground, similar to a modern balance bike used by young children today." },
    { label: "B", text: "Pedal-driven bicycles did not appear until the 1860s, when French inventors attached pedals directly to the front wheel, creating a design known as the \"velocipede\". Popularly nicknamed the \"boneshaker\" due to its rigid iron frame and wooden wheels, which transmitted every bump in the road directly to the rider, the velocipede was uncomfortable but represented a crucial step toward self-propelled cycling." },
    { label: "C", text: "The 1870s saw the emergence of the \"penny-farthing\", recognisable by its enormous front wheel and comparatively tiny rear wheel. The oversized front wheel allowed for greater speed per pedal rotation, since gearing mechanisms did not yet exist, but the design was notoriously unstable and dangerous; riders sat perched high above the ground and could be thrown forward over the handlebars, an accident serious enough to have its own name, \"taking a header\"." },
    { label: "D", text: "The modern bicycle's fundamental design, featuring two similarly sized wheels, a chain-driven rear wheel, and a diamond-shaped frame, emerged in the 1880s with the invention of the \"safety bicycle\". This design proved dramatically safer and more comfortable than the penny-farthing, and its popularity was further boosted by John Boyd Dunlop's development of the pneumatic, or air-filled, rubber tyre in 1888, which greatly improved comfort by absorbing shocks from uneven road surfaces." },
    { label: "E", text: "Beyond transportation, the bicycle's rise in the late nineteenth century had notable social consequences. It offered ordinary people, including women who faced significant social restrictions at the time, newfound personal mobility and independence. American activist Susan B. Anthony famously remarked that the bicycle had done more for women's emancipation than any other single development, as it required practical clothing and enabled unaccompanied travel in an era when both were far from guaranteed." },
  ],
  questionGroups: [
    {
      type: "tfng",
      instructions: "Do the following statements agree with the information given in the passage? Choose TRUE, FALSE or NOT GIVEN.",
      questions: [
        { id: "t4p1q1", number: 1, prompt: "The draisine had pedals.", correctAnswer: "FALSE" },
        { id: "t4p1q2", number: 2, prompt: "The velocipede was known for being uncomfortable to ride.", correctAnswer: "TRUE" },
        { id: "t4p1q3", number: 3, prompt: "The penny-farthing's front and rear wheels were similar in size.", correctAnswer: "FALSE" },
        { id: "t4p1q4", number: 4, prompt: "Falling from a penny-farthing had a specific name.", correctAnswer: "TRUE" },
        { id: "t4p1q5", number: 5, prompt: "John Boyd Dunlop invented the diamond-shaped bicycle frame.", correctAnswer: "FALSE" },
        { id: "t4p1q6", number: 6, prompt: "Susan B. Anthony believed cycling helped women's independence more than anything else.", correctAnswer: "TRUE" },
      ],
    },
    {
      type: "mc",
      instructions: "Choose the correct letter, A, B, C or D.",
      questions: [
        { id: "t4p1q7", number: 7, prompt: "The draisine was propelled by", options: ["pedals", "pushing feet against the ground", "a chain", "steam"], correctAnswer: "pushing feet against the ground" },
        { id: "t4p1q8", number: 8, prompt: "The velocipede's nickname \"boneshaker\" referred to", options: ["its speed", "its rigid, uncomfortable ride", "its weight", "its unusual colour"], correctAnswer: "its rigid, uncomfortable ride" },
        { id: "t4p1q9", number: 9, prompt: "What allowed penny-farthings to travel faster per pedal rotation?", options: ["gears", "a large front wheel", "pneumatic tyres", "a lightweight frame"], correctAnswer: "a large front wheel" },
        { id: "t4p1q10", number: 10, prompt: "What design feature defined the safety bicycle?", options: ["a giant front wheel", "two similarly sized wheels and chain drive", "three wheels", "no pedals"], correctAnswer: "two similarly sized wheels and chain drive" },
        { id: "t4p1q11", number: 11, prompt: "Dunlop's pneumatic tyre improved rides mainly by", options: ["increasing speed", "reducing weight", "absorbing shock from bumps", "making bikes cheaper"], correctAnswer: "absorbing shock from bumps" },
        { id: "t4p1q12", number: 12, prompt: "According to the passage, bicycles gave women greater", options: ["wealth", "mobility and independence", "voting rights", "education"], correctAnswer: "mobility and independence" },
        { id: "t4p1q13", number: 13, prompt: "The passage suggests early bicycle history was", options: ["carefully planned", "experimental and impractical at times", "primarily military", "unchanged since 1817"], correctAnswer: "experimental and impractical at times" },
      ],
    },
  ],
};

const TEST4_P2 = {
  id: "t4-p2",
  title: "The Science of Sleep Cycles",
  topicArea: "Science",
  difficulty: "Moderate",
  paragraphs: [
    { label: "A", text: "Sleep, once regarded by scientists as a largely passive state in which the brain simply switched off, is now understood to be an active, highly structured process involving distinct, cyclically repeating stages. Modern sleep research relies heavily on polysomnography, a technique that simultaneously records brain waves, eye movements, and muscle activity, allowing researchers to distinguish between different sleep stages with considerable precision." },
    { label: "B", text: "A typical night's sleep is divided into several cycles, each lasting approximately ninety minutes, comprising two broad categories: non-rapid eye movement (NREM) sleep and rapid eye movement (REM) sleep. NREM sleep itself is further subdivided into three stages of progressively deeper sleep, characterised by slowing brain wave activity, decreasing heart rate, and reduced responsiveness to external stimuli. The deepest of these stages, often termed slow-wave sleep, is considered particularly important for physical restoration and immune function." },
    { label: "C", text: "REM sleep, by contrast, is characterised by rapid eye movements beneath closed eyelids, increased brain activity resembling wakefulness, and vivid dreaming. Paradoxically, despite this heightened brain activity, the body's voluntary muscles become almost entirely paralysed during REM sleep, a state researchers believe prevents individuals from physically acting out their dreams. REM sleep episodes lengthen progressively across the night, meaning the final sleep cycle before waking typically contains substantially more REM sleep than the first." },
    { label: "D", text: "The relative proportion of NREM and REM sleep, and the overall structure of sleep cycles, shifts considerably across the human lifespan. Infants spend a considerably higher proportion of total sleep time in REM sleep compared to adults, a pattern researchers hypothesise may support the rapid brain development characteristic of early life. Sleep architecture also becomes more fragmented with advancing age, with older adults typically experiencing more frequent awakenings and a reduced proportion of slow-wave sleep compared to younger adults." },
    { label: "E", text: "Disruption to normal sleep architecture, whether through sleep disorders, shift work, or simply insufficient sleep duration, has been linked to a wide range of negative health outcomes, including impaired cognitive function, weakened immune response, and increased risk of cardiovascular disease. Sleep researchers increasingly emphasise that sleep quality, meaning the extent to which normal cyclical sleep architecture is preserved, may matter as much as total sleep duration for overall health, a finding with significant implications for how sleep problems are diagnosed and treated." },
  ],
  questionGroups: [
    {
      type: "matching_heading",
      options: [
        "How sleep patterns change from childhood to old age",
        "Measuring what happens in the brain during sleep",
        "The distinctive features of REM sleep",
        "The stages and function of non-REM sleep",
        "Why sleep quality may matter more than sleep length",
        "The discovery of dreaming in animals",
        "Comparing sleep needs across different species",
      ],
      questions: [
        { id: "t4p2q14", number: 14, prompt: "Paragraph A", correctAnswer: "ii" },
        { id: "t4p2q15", number: 15, prompt: "Paragraph B", correctAnswer: "iv" },
        { id: "t4p2q16", number: 16, prompt: "Paragraph C", correctAnswer: "iii" },
        { id: "t4p2q17", number: 17, prompt: "Paragraph D", correctAnswer: "i" },
        { id: "t4p2q18", number: 18, prompt: "Paragraph E", correctAnswer: "v" },
      ],
    },
    {
      type: "completion",
      instructions: "Complete the sentences below. Choose NO MORE THAN TWO WORDS from the passage for each answer.",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t4p2q19", number: 19, prompt: "Researchers use ______ to record brain waves, eye movements, and muscle activity during sleep.", acceptableAnswers: ["polysomnography"] },
        { id: "t4p2q20", number: 20, prompt: "Sleep cycles typically last approximately ______ minutes each.", acceptableAnswers: ["ninety", "90"] },
        { id: "t4p2q21", number: 21, prompt: "The deepest stage of NREM sleep is often called ______ sleep.", acceptableAnswers: ["slow-wave"] },
        { id: "t4p2q22", number: 22, prompt: "During REM sleep, the body's voluntary muscles become almost entirely ______.", acceptableAnswers: ["paralysed"] },
        { id: "t4p2q23", number: 23, prompt: "REM sleep episodes become progressively ______ across the night.", acceptableAnswers: ["longer"] },
        { id: "t4p2q24", number: 24, prompt: "______ typically spend a higher proportion of sleep time in REM sleep than adults.", acceptableAnswers: ["infants"] },
        { id: "t4p2q25", number: 25, prompt: "Older adults typically experience more frequent ______ during the night.", acceptableAnswers: ["awakenings"] },
        { id: "t4p2q26", number: 26, prompt: "Disrupted sleep has been linked to increased risk of ______ disease.", acceptableAnswers: ["cardiovascular"] },
      ],
    },
  ],
};

const TEST4_P3 = {
  id: "t4-p3",
  title: "The Debate Over Universal Basic Income",
  topicArea: "Economics",
  difficulty: "Harder",
  paragraphs: [
    { label: "A", text: "Universal basic income (UBI), a policy proposal in which a government provides all citizens with a regular, unconditional cash payment regardless of employment status or income level, has moved from a fringe economic idea to a subject of serious policy debate and experimentation over the past two decades. Proponents and critics alike frequently invoke concerns about automation, the ongoing replacement of human labour by machines and software, as a central justification for taking the proposal seriously, though the two camps draw sharply different conclusions from this shared premise." },
    { label: "B", text: "Advocates argue that UBI would provide a crucial safety net as automation displaces workers from traditional employment, particularly in sectors such as manufacturing, transportation, and increasingly, administrative and even creative work. Beyond addressing technological displacement, supporters contend that an unconditional payment would reduce the administrative overhead and stigma associated with means-tested welfare programmes, which typically require recipients to prove eligibility through often burdensome bureaucratic processes, while granting individuals greater freedom to pursue education, caregiving responsibilities, or entrepreneurial ventures without the immediate pressure of financial survival." },
    { label: "C", text: "Critics, however, raise several substantial objections. A frequently cited concern is cost: providing a meaningful payment to an entire population is enormously expensive, and critics question whether such spending could be sustained without prohibitively high taxation or significant cuts to other public services. A related concern involves labour market effects; some economists worry that guaranteed income, even at a modest level, could reduce incentives to work, potentially shrinking the overall labour supply and, by extension, tax revenue needed to fund the programme itself." },
    { label: "D", text: "Empirical evidence remains limited but growing, drawn from a number of pilot programmes conducted in various countries, including Finland, Kenya, and several American cities. Results from these trials have been genuinely mixed and are often contested by advocates on both sides. Some pilots have reported modest improvements in recipients' psychological wellbeing and only marginal reductions in employment, findings advocates cite as evidence against the labour-supply concerns raised by critics. Other researchers caution that short-term, small-scale pilots, often involving payments to a limited number of individuals within an otherwise unchanged economic system, may not accurately predict the effects of a genuinely universal, permanent, nationwide programme." },
    { label: "E", text: "The debate over UBI ultimately extends well beyond narrow economic calculations into more fundamental questions about the purpose of social welfare systems and the relationship between paid employment and human dignity. Some advocates frame UBI as a matter of basic economic rights in an era of technological abundance, while critics, even some who are broadly sympathetic to expanding social safety nets, worry that an unconditional cash payment might be a less effective use of public resources than targeted investments in areas such as healthcare, education, or job retraining programmes tailored to specific community needs." },
  ],
  questionGroups: [
    {
      type: "ynng",
      instructions: "Do the following statements agree with the claims of the writer? Choose YES, NO or NOT GIVEN.",
      questions: [
        { id: "t4p3q27", number: 27, prompt: "Both supporters and critics of UBI reference automation as relevant to the debate.", correctAnswer: "YES" },
        { id: "t4p3q28", number: 28, prompt: "The writer states that UBI would definitely reduce administrative costs.", correctAnswer: "NOT GIVEN" },
        { id: "t4p3q29", number: 29, prompt: "All economists agree that UBI would reduce the incentive to work.", correctAnswer: "NO" },
        { id: "t4p3q30", number: 30, prompt: "Pilot programme results have been consistent across all countries studied.", correctAnswer: "NO" },
        { id: "t4p3q31", number: 31, prompt: "Small-scale pilot programmes may not reliably predict the effects of a full national UBI programme.", correctAnswer: "YES" },
        { id: "t4p3q32", number: 32, prompt: "Critics of UBI never support expanding social welfare in any form.", correctAnswer: "NO" },
      ],
    },
    {
      type: "short_answer",
      instructions: "Answer the questions below. Choose NO MORE THAN THREE WORDS from the passage for each answer.",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t4p3q33", number: 33, prompt: "What ongoing process do both advocates and critics cite as relevant to the UBI debate?", acceptableAnswers: ["automation"] },
        { id: "t4p3q34", number: 34, prompt: "What type of welfare programme does UBI aim to improve upon, according to supporters?", acceptableAnswers: ["means-tested welfare", "means-tested welfare programmes"] },
        { id: "t4p3q35", number: 35, prompt: "Name one country mentioned where a UBI pilot programme has taken place.", acceptableAnswers: ["finland", "kenya"] },
        { id: "t4p3q36", number: 36, prompt: "What do critics suggest might be a better use of public funds than UBI?", acceptableAnswers: ["healthcare, education, or job retraining", "healthcare", "education", "job retraining"] },
      ],
    },
    {
      type: "completion",
      instructions: "Complete the summary below. Choose ONE WORD ONLY from the passage for each answer.",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "The case for and against UBI",
      summaryTemplate: "Universal basic income involves providing every citizen with a regular, (37)______ cash payment. Supporters argue it would help workers affected by (38)______ and reduce the stigma linked to traditional welfare systems. Critics worry about the high (39)______ of such a programme and its possible effect on people's willingness to work. Evidence from pilot programmes remains (40)______, with different studies producing different results.",
      questions: [
        { id: "t4p3q37", number: 37, acceptableAnswers: ["unconditional"] },
        { id: "t4p3q38", number: 38, acceptableAnswers: ["automation"] },
        { id: "t4p3q39", number: 39, acceptableAnswers: ["cost"] },
        { id: "t4p3q40", number: 40, acceptableAnswers: ["mixed"] },
      ],
    },
  ],
};

const READING_TEST_4 = { id: "rtest-4", number: 4, passages: [TEST4_P1, TEST4_P2, TEST4_P3] };


/* ============================================================
   DATA: READING TEST 5
   ============================================================ */
const TEST5_P1 = {
  id: "t5-p1",
  title: "The Origins of the Modern Zoo",
  topicArea: "History",
  difficulty: "Easier",
  paragraphs: [
    { label: "A", text: "Structures for the display and keeping of exotic animals have existed since antiquity, with rulers in ancient Egypt, China, and Mesopotamia maintaining private collections, often called menageries, as symbols of wealth and power rather than for public education or entertainment. These early collections were typically accessible only to royalty and their guests, and the animals were often kept in conditions that prioritised visual display over the animals' welfare or natural behaviours." },
    { label: "B", text: "The modern zoo, characterised by public accessibility and, at least nominally, an educational or scientific mission, is generally traced to eighteenth and nineteenth-century Europe. The Tiergarten Schönbrunn in Vienna, established in 1752 as an imperial menagerie, is often cited as the oldest zoo in the world still operating today, though it did not open to the general public until several decades later. London Zoo, opened in 1828, was notable for its explicit association with scientific study, having been founded by the Zoological Society of London primarily as a research collection before later admitting paying members of the public." },
    { label: "C", text: "Throughout the nineteenth and much of the twentieth century, zoo enclosures were frequently small, sparse, and designed primarily for visitor visibility rather than animal wellbeing, often consisting of little more than barred cages set against a painted backdrop. This approach began to shift significantly from the mid-twentieth century onward, influenced by growing scientific understanding of animal behaviour and increasing public concern for animal welfare, leading to the development of naturalistic enclosures intended to more closely replicate an animal's native habitat and permit more natural behaviours." },
    { label: "D", text: "Contemporary zoos increasingly emphasise conservation as a core institutional purpose, participating in coordinated breeding programmes for endangered species, some of which have contributed to the reintroduction of species into the wild that would otherwise likely have gone extinct. The California condor and the Arabian oryx are frequently cited as conservation success stories substantially supported by coordinated zoo breeding efforts, both species having been brought back from the brink of extinction through captive breeding followed by carefully managed reintroduction programmes." },
    { label: "E", text: "Nonetheless, zoos remain a subject of ongoing ethical debate. Critics argue that confining wild animals, regardless of enclosure quality, inherently compromises animal welfare and autonomy, and question whether the educational and conservation benefits zoos claim to provide genuinely justify this cost. Defenders counter that well-managed modern zoos play an irreplaceable role in conservation, research, and public education about biodiversity, particularly given the accelerating rate of habitat loss and species extinction occurring in the wild, arguing that the choice is not between wild freedom and captivity but between managed captivity and, in some cases, extinction." },
  ],
  questionGroups: [
    {
      type: "tfng",
      instructions: "Do the following statements agree with the information given in the passage? Choose TRUE, FALSE or NOT GIVEN.",
      questions: [
        { id: "t5p1q1", number: 1, prompt: "Ancient menageries were generally open to the public.", correctAnswer: "FALSE" },
        { id: "t5p1q2", number: 2, prompt: "Tiergarten Schönbrunn opened to the public immediately after it was established in 1752.", correctAnswer: "FALSE" },
        { id: "t5p1q3", number: 3, prompt: "London Zoo was originally founded mainly as a research collection.", correctAnswer: "TRUE" },
        { id: "t5p1q4", number: 4, prompt: "Early zoo enclosures were generally designed with animal welfare as the top priority.", correctAnswer: "FALSE" },
        { id: "t5p1q5", number: 5, prompt: "The California condor has been reintroduced into the wild through breeding programmes.", correctAnswer: "TRUE" },
        { id: "t5p1q6", number: 6, prompt: "The passage states the exact number of species saved by zoo breeding programmes.", correctAnswer: "NOT GIVEN" },
      ],
    },
    {
      type: "mc",
      instructions: "Choose the correct letter, A, B, C or D.",
      questions: [
        { id: "t5p1q7", number: 7, prompt: "Ancient menageries primarily served as", options: ["public education centres", "symbols of wealth and power", "scientific laboratories", "tourist attractions"], correctAnswer: "symbols of wealth and power" },
        { id: "t5p1q8", number: 8, prompt: "Which zoo is often cited as the oldest still operating today?", options: ["London Zoo", "Tiergarten Schönbrunn", "Berlin Zoo", "Bronx Zoo"], correctAnswer: "Tiergarten Schönbrunn" },
        { id: "t5p1q9", number: 9, prompt: "London Zoo was founded by", options: ["the British monarchy", "the Zoological Society of London", "private investors", "a university"], correctAnswer: "the Zoological Society of London" },
        { id: "t5p1q10", number: 10, prompt: "Naturalistic enclosures were developed in response to", options: ["rising ticket prices", "growing understanding of animal behaviour and welfare concerns", "government regulation only", "declining visitor numbers"], correctAnswer: "growing understanding of animal behaviour and welfare concerns" },
        { id: "t5p1q11", number: 11, prompt: "Which two species are given as conservation success stories?", options: ["pandas and tigers", "California condor and Arabian oryx", "elephants and rhinos", "lions and cheetahs"], correctAnswer: "California condor and Arabian oryx" },
        { id: "t5p1q12", number: 12, prompt: "Critics of zoos primarily question", options: ["the cost of zoo tickets", "whether captivity can ever be justified given welfare concerns", "the quality of zoo food", "zoo opening hours"], correctAnswer: "whether captivity can ever be justified given welfare concerns" },
        { id: "t5p1q13", number: 13, prompt: "Defenders of zoos argue their role is", options: ["purely commercial", "irreplaceable for conservation, research and education", "unnecessary given other conservation methods", "mainly historical"], correctAnswer: "irreplaceable for conservation, research and education" },
      ],
    },
  ],
};

const TEST5_P2 = {
  id: "t5-p2",
  title: "Vertical Farming and Urban Agriculture",
  topicArea: "Technology",
  difficulty: "Moderate",
  paragraphs: [
    { label: "A", text: "Vertical farming, the practice of growing crops in stacked layers within controlled indoor environments, often housed in repurposed warehouses or purpose-built facilities, has emerged over the past decade as a potential response to several converging pressures on conventional agriculture: a growing global population, shrinking arable land per capita, and the environmental costs associated with transporting food long distances from rural farms to urban consumers." },
    { label: "B", text: "Unlike traditional agriculture, vertical farms typically rely on hydroponic or aeroponic growing systems, in which plants are grown without soil, their roots instead suspended in nutrient-rich water solutions or periodically misted with nutrient solution. Combined with precisely controlled artificial lighting, usually LED systems tuned to wavelengths optimal for plant growth, and carefully regulated temperature and humidity, these systems allow continuous, weather-independent cultivation regardless of external climate or season." },
    { label: "C", text: "Proponents highlight several potential advantages. Vertical farms can, in principle, achieve dramatically higher yields per square metre of land than conventional farming, since crops are stacked in multiple layers and growing cycles can continue year-round without seasonal interruption. Water usage is also typically far lower, since hydroponic systems recirculate water rather than allowing it to run off or evaporate as occurs in open-field agriculture, and proximity to urban consumers can substantially reduce transportation-related emissions and food spoilage during transit." },
    { label: "D", text: "Significant challenges remain, however. The energy required to power artificial lighting and climate control systems is substantial, and unless this energy comes from renewable sources, the environmental benefits of reduced transportation and water use may be at least partially offset by increased electricity consumption. High initial construction and equipment costs also mean vertical farms have thus far tended to focus on high-value, fast-growing crops such as leafy greens and herbs, rather than staple crops like wheat or rice, which offer lower profit margins relative to the substantial capital investment required." },
    { label: "E", text: "Whether vertical farming can meaningfully address global food security challenges, as opposed to serving a relatively narrow, premium urban market for fresh produce, remains a matter of active debate among agricultural economists. Some researchers argue that vertical farming is best understood as a complement to, rather than a replacement for, conventional agriculture, potentially useful for supplying fresh produce to dense urban areas or regions with limited arable land, while staple crop production continues to rely primarily on traditional, land-based farming methods for the foreseeable future." },
  ],
  questionGroups: [
    {
      type: "matching_heading",
      options: [
        "The technology that allows crops to grow without soil",
        "Weighing whether vertical farming can solve food security challenges",
        "The environmental and efficiency benefits claimed by supporters",
        "Global pressures behind the growth of vertical farming",
        "Cost and energy barriers that limit current vertical farms",
        "Government subsidies for vertical farm construction",
        "Comparing crop yields across different climates",
      ],
      questions: [
        { id: "t5p2q14", number: 14, prompt: "Paragraph A", correctAnswer: "iv" },
        { id: "t5p2q15", number: 15, prompt: "Paragraph B", correctAnswer: "i" },
        { id: "t5p2q16", number: 16, prompt: "Paragraph C", correctAnswer: "iii" },
        { id: "t5p2q17", number: 17, prompt: "Paragraph D", correctAnswer: "v" },
        { id: "t5p2q18", number: 18, prompt: "Paragraph E", correctAnswer: "ii" },
      ],
    },
    {
      type: "completion",
      instructions: "Complete the sentences below. Choose NO MORE THAN TWO WORDS from the passage for each answer.",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t5p2q19", number: 19, prompt: "Vertical farms typically use ______ or aeroponic systems instead of soil.", acceptableAnswers: ["hydroponic"] },
        { id: "t5p2q20", number: 20, prompt: "Plant roots in hydroponic systems are suspended in nutrient-rich ______.", acceptableAnswers: ["water solutions", "water"] },
        { id: "t5p2q21", number: 21, prompt: "Vertical farms commonly use ______ lighting systems tuned to specific wavelengths.", acceptableAnswers: ["led", "LED"] },
        { id: "t5p2q22", number: 22, prompt: "Because water is recirculated, hydroponic systems typically use far less ______ than open-field farming.", acceptableAnswers: ["water"] },
        { id: "t5p2q23", number: 23, prompt: "The substantial ______ required for lighting and climate control is a major challenge for vertical farms.", acceptableAnswers: ["energy"] },
        { id: "t5p2q24", number: 24, prompt: "Vertical farms have mostly focused on high-value crops such as leafy greens and ______.", acceptableAnswers: ["herbs"] },
        { id: "t5p2q25", number: 25, prompt: "High initial ______ and equipment costs limit which crops vertical farms typically grow.", acceptableAnswers: ["construction"] },
        { id: "t5p2q26", number: 26, prompt: "Some researchers see vertical farming as a ______ to conventional agriculture rather than a replacement.", acceptableAnswers: ["complement"] },
      ],
    },
  ],
};

const TEST5_P3 = {
  id: "t5-p3",
  title: "The Linguistics of Language Extinction",
  topicArea: "Linguistics",
  difficulty: "Harder",
  paragraphs: [
    { label: "A", text: "Of the roughly seven thousand languages spoken across the world today, linguists estimate that a substantial proportion, by some projections as many as half, may cease to be spoken by the end of the twenty-first century. Language endangerment and extinction, while not a new phenomenon historically, has accelerated markedly in recent decades, driven by a combination of globalisation, urbanisation, and the dominance of a small number of major world languages in education, media, and commerce." },
    { label: "B", text: "Linguists typically classify languages along a continuum of endangerment, ranging from \"vulnerable\", where a language is spoken by most children but restricted to limited domains such as the home, to \"critically endangered\", where the youngest fluent speakers are elderly and the language is no longer being transmitted to younger generations, and finally to \"extinct\", where no fluent speakers remain. This classification system, while useful, has been criticised by some scholars for potentially understating the severity of decline in specific cases, since a language can appear numerically stable while nonetheless losing the intergenerational transmission necessary for genuine long-term survival." },
    { label: "C", text: "The consequences of language loss extend considerably beyond communication itself. Many linguists argue that each language encodes a distinct way of categorising and understanding the world, including specialised vocabulary reflecting unique ecological knowledge, such as detailed terminology for local plant species, weather patterns, or traditional medicinal practices, accumulated and refined over many generations. When a language disappears without adequate documentation, this embedded cultural and ecological knowledge is frequently lost alongside it, a loss that cannot be straightforwardly recovered once the last fluent speakers have passed away." },
    { label: "D", text: "In response, linguists and affected communities have pursued various documentation and revitalisation strategies. Documentation efforts typically involve creating audio and video recordings, detailed grammatical descriptions, and dictionaries before a language's remaining speakers pass away, preserving at minimum a scholarly record even where active daily use cannot be sustained. Revitalisation efforts go further, actively working to increase the number of speakers and expand a language's use into new domains, often through targeted educational programmes, immersion schools specifically for children, and, increasingly, digital and social media initiatives designed to make endangered languages more visible and usable in contemporary contexts." },
    { label: "E", text: "The Hebrew language's revival, transforming from a language used primarily for religious and scholarly purposes into a fully modern vernacular spoken natively by millions in Israel, is frequently cited as the most successful example of large-scale language revitalisation, though scholars caution that Hebrew's unique historical, religious, and political circumstances make it a difficult model to directly replicate for the vast majority of endangered languages worldwide, many of which lack comparable institutional and governmental support." },
  ],
  questionGroups: [
    {
      type: "matching_ending",
      instructions: "Complete each sentence with the correct ending, A–H, below.",
      options: [
        "may not be spoken by the end of this century.",
        "has been criticised for potentially understating decline.",
        "only the oldest speakers remain fluent.",
        "can be lost when the language disappears.",
        "before a language's speakers pass away.",
        "of its unusual historical and political circumstances.",
        "is spoken fluently by children everywhere.",
        "requires no government support at all.",
      ],
      questions: [
        { id: "t5p3q27", number: 27, prompt: "According to some projections, roughly half of the world's languages", correctAnswer: "may not be spoken by the end of this century." },
        { id: "t5p3q28", number: 28, prompt: "The classification system used by linguists to describe endangerment", correctAnswer: "has been criticised for potentially understating decline." },
        { id: "t5p3q29", number: 29, prompt: "A critically endangered language is typically one in which", correctAnswer: "only the oldest speakers remain fluent." },
        { id: "t5p3q30", number: 30, prompt: "Ecological and cultural knowledge embedded in a language", correctAnswer: "can be lost when the language disappears." },
        { id: "t5p3q31", number: 31, prompt: "Documentation efforts aim to preserve a scholarly record", correctAnswer: "before a language's speakers pass away." },
        { id: "t5p3q32", number: 32, prompt: "Hebrew's revival is considered difficult to replicate because", correctAnswer: "of its unusual historical and political circumstances." },
      ],
    },
    {
      type: "short_answer",
      instructions: "Answer the questions below. Choose NO MORE THAN THREE WORDS from the passage for each answer.",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t5p3q33", number: 33, prompt: "How many languages are spoken across the world today, according to the passage?", acceptableAnswers: ["seven thousand", "roughly seven thousand"] },
        { id: "t5p3q34", number: 34, prompt: "What is the term for the most severe stage of language endangerment, where no fluent speakers remain?", acceptableAnswers: ["extinct"] },
        { id: "t5p3q35", number: 35, prompt: "What kind of specialised vocabulary does the passage give as an example of ecological knowledge encoded in language?", acceptableAnswers: ["local plant species", "plant species", "weather patterns", "medicinal practices"] },
        { id: "t5p3q36", number: 36, prompt: "In what country has Hebrew become a natively spoken modern vernacular?", acceptableAnswers: ["israel"] },
      ],
    },
    {
      type: "completion",
      instructions: "Complete the summary below. Choose ONE WORD ONLY from the passage for each answer.",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Why languages disappear",
      summaryTemplate: "Linguists estimate that a large number of the world's languages may disappear by the end of this (37)______. Languages are classified along a scale of endangerment, from vulnerable to critically endangered to fully (38)______. When a language is lost, valuable cultural and ecological (39)______ often disappears with it. To prevent this, linguists pursue both documentation and (40)______ strategies, the latter aiming to actively increase the number of speakers.",
      questions: [
        { id: "t5p3q37", number: 37, acceptableAnswers: ["century"] },
        { id: "t5p3q38", number: 38, acceptableAnswers: ["extinct"] },
        { id: "t5p3q39", number: 39, acceptableAnswers: ["knowledge"] },
        { id: "t5p3q40", number: 40, acceptableAnswers: ["revitalisation", "revitalization"] },
      ],
    },
  ],
};

const READING_TEST_5 = { id: "rtest-5", number: 5, passages: [TEST5_P1, TEST5_P2, TEST5_P3] };

/* ============================================================
   DATA: READING TEST 6
   ============================================================ */
const TEST6_P1 = {
  id: "t6-p1",
  title: "The History of Public Libraries",
  topicArea: "History",
  difficulty: "Easier",
  paragraphs: [
    { label: "A", text: "Libraries containing written records have existed since antiquity, with the Library of Alexandria in ancient Egypt, founded in the third century BCE, standing as perhaps the most famous example, reputedly containing hundreds of thousands of scrolls covering the accumulated knowledge of the ancient world. However, such early libraries were generally restricted to scholars, religious officials, or the wealthy, bearing little resemblance to the freely accessible public libraries familiar today." },
    { label: "B", text: "The modern concept of a publicly funded, freely accessible library open to all members of a community developed gradually over the nineteenth century, particularly in Britain and the United States. The Public Libraries Act of 1850 in Britain allowed local authorities to establish and fund libraries using public money for the first time, reflecting a broader Victorian-era belief in self-improvement through reading and education as a means of social advancement for the working classes." },
    { label: "C", text: "Industrialist Andrew Carnegie played an outsized role in the spread of public libraries, particularly in the United States, funding the construction of over 2,500 libraries across the English-speaking world between the 1880s and 1919. Carnegie's funding model typically required local communities to provide the building site and commit to ongoing funding for library operations and book purchases, ensuring that Carnegie libraries became genuinely community-supported institutions rather than simply externally imposed gifts." },
    { label: "D", text: "Throughout the twentieth century, public libraries expanded their role considerably beyond simply lending books, increasingly offering services such as public meeting spaces, children's programming, and, from the late twentieth century onward, public internet access, a service that has proven particularly significant for individuals lacking home internet access or personal computing devices, effectively positioning libraries as important sites for digital inclusion." },
    { label: "E", text: "In the twenty-first century, public libraries face ongoing questions about their continued relevance and funding amid declining print circulation in some regions and the ready availability of digital information elsewhere. Library advocates counter that libraries increasingly serve broader community functions beyond information provision, including serving as social hubs, providing services to vulnerable populations such as the homeless, and offering free access to digital resources and skills training, arguing that these expanded roles justify continued, and in some cases increased, public investment." },
  ],
  questionGroups: [
    {
      type: "tfng",
      instructions: "Do the following statements agree with the information given in the passage? Choose TRUE, FALSE or NOT GIVEN.",
      questions: [
        { id: "t6p1q1", number: 1, prompt: "The Library of Alexandria was freely accessible to all members of the public.", correctAnswer: "FALSE" },
        { id: "t6p1q2", number: 2, prompt: "The Public Libraries Act of 1850 allowed public funding of libraries in Britain for the first time.", correctAnswer: "TRUE" },
        { id: "t6p1q3", number: 3, prompt: "Andrew Carnegie funded fewer than 1,000 libraries.", correctAnswer: "FALSE" },
        { id: "t6p1q4", number: 4, prompt: "Carnegie required communities to contribute toward ongoing library funding.", correctAnswer: "TRUE" },
        { id: "t6p1q5", number: 5, prompt: "Public internet access became a common library service before the late twentieth century.", correctAnswer: "FALSE" },
        { id: "t6p1q6", number: 6, prompt: "Library funding is increasing in every region of the world today.", correctAnswer: "NOT GIVEN" },
      ],
    },
    {
      type: "mc",
      instructions: "Choose the correct letter, A, B, C or D.",
      questions: [
        { id: "t6p1q7", number: 7, prompt: "The Library of Alexandria was located in", options: ["Britain", "ancient Egypt", "the United States", "ancient Rome"], correctAnswer: "ancient Egypt" },
        { id: "t6p1q8", number: 8, prompt: "The Public Libraries Act of 1850 reflected a Victorian belief in", options: ["religious education", "self-improvement through reading", "military training", "private scholarship"], correctAnswer: "self-improvement through reading" },
        { id: "t6p1q9", number: 9, prompt: "Carnegie's funding model required local communities to", options: ["pay for all books indefinitely", "provide the site and commit to ongoing funding", "rename the library after him", "build the library themselves"], correctAnswer: "provide the site and commit to ongoing funding" },
        { id: "t6p1q10", number: 10, prompt: "In the twentieth century, libraries expanded to offer", options: ["only book lending", "meeting spaces, children's programmes, and internet access", "only research services", "exclusively digital services"], correctAnswer: "meeting spaces, children's programmes, and internet access" },
        { id: "t6p1q11", number: 11, prompt: "Public internet access in libraries has been especially significant for", options: ["wealthy patrons", "people without home internet access", "local governments", "publishers"], correctAnswer: "people without home internet access" },
        { id: "t6p1q12", number: 12, prompt: "Library advocates argue that libraries remain relevant because of", options: ["rising print book sales", "their broader community and social functions", "declining need for information access", "reduced government interest"], correctAnswer: "their broader community and social functions" },
        { id: "t6p1q13", number: 13, prompt: "The passage suggests public libraries today face questions about", options: ["their location", "their continued relevance and funding", "their book selection", "their opening hours"], correctAnswer: "their continued relevance and funding" },
      ],
    },
  ],
};

const TEST6_P2 = {
  id: "t6-p2",
  title: "The Rise of Electric Vehicles",
  topicArea: "Technology",
  difficulty: "Moderate",
  paragraphs: [
    { label: "A", text: "Electric vehicles (EVs), automobiles powered by electric motors drawing energy from rechargeable batteries rather than internal combustion engines burning fossil fuels, are not, contrary to popular assumption, a particularly recent invention. Early electric vehicles enjoyed a period of genuine popularity in the late nineteenth and early twentieth centuries, at one point outselling both steam and petrol-powered vehicles in the United States, before petrol vehicles ultimately gained the upper hand due to cheaper fuel, longer range, and the mass production efficiencies pioneered by manufacturers such as Ford." },
    { label: "B", text: "Interest in electric vehicles remained relatively marginal for most of the twentieth century, resurfacing periodically in response to oil price shocks or environmental concerns before again receding as petrol prices stabilised and battery technology remained comparatively expensive and limited in capacity. The current resurgence of electric vehicles, beginning in earnest in the early twenty-first century, has been driven by a substantially different combination of factors: growing concern about climate change and vehicle emissions, significant government incentives in many countries, and crucially, dramatic improvements in lithium-ion battery technology, which have simultaneously increased vehicle range and reduced production costs." },
    { label: "C", text: "Despite this progress, several challenges continue to shape the pace of EV adoption. Charging infrastructure remains considerably less widespread and convenient than the extensive network of petrol stations built up over the preceding century, particularly in rural areas and for drivers lacking access to home charging facilities such as those living in apartments without dedicated parking. Battery production also raises its own environmental and ethical concerns, given that key materials such as lithium and cobalt are geographically concentrated in a small number of countries and their extraction has, in some documented cases, been associated with significant environmental damage and problematic labour practices." },
    { label: "D", text: "Governments in many countries have introduced a range of policies to accelerate the transition toward electric vehicles, including purchase subsidies, tax incentives, investment in public charging infrastructure, and, in some jurisdictions, announced future bans on the sale of new petrol and diesel vehicles from a specified future date. The effectiveness and consistency of these policies vary considerably between countries, and some critics argue that current incentive structures disproportionately benefit wealthier consumers who can already afford the comparatively higher upfront purchase price of many electric vehicle models." },
    { label: "E", text: "Looking ahead, most major automobile manufacturers have announced substantial commitments to electrify significant portions of their vehicle lineups over the coming decade, suggesting that, barring major unforeseen setbacks, the shift toward electric vehicles is likely to continue and potentially accelerate. Whether this transition proceeds quickly enough to meaningfully contribute to broader climate change mitigation targets, however, remains a subject of considerable ongoing debate among energy policy analysts and environmental researchers." },
  ],
  questionGroups: [
    {
      type: "matching_heading",
      options: [
        "Why petrol vehicles overtook early electric cars",
        "Policies governments use to encourage EV adoption",
        "What is driving today's renewed interest in EVs",
        "Remaining practical and ethical obstacles to EV adoption",
        "What the future may hold for vehicle electrification",
        "The invention of the internal combustion engine",
        "Consumer attitudes toward vehicle safety",
      ],
      questions: [
        { id: "t6p2q14", number: 14, prompt: "Paragraph A", correctAnswer: "i" },
        { id: "t6p2q15", number: 15, prompt: "Paragraph B", correctAnswer: "iii" },
        { id: "t6p2q16", number: 16, prompt: "Paragraph C", correctAnswer: "iv" },
        { id: "t6p2q17", number: 17, prompt: "Paragraph D", correctAnswer: "ii" },
        { id: "t6p2q18", number: 18, prompt: "Paragraph E", correctAnswer: "v" },
      ],
    },
    {
      type: "completion",
      instructions: "Complete the sentences below. Choose NO MORE THAN TWO WORDS from the passage for each answer.",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t6p2q19", number: 19, prompt: "Early electric vehicles once outsold both steam and ______ vehicles in the United States.", acceptableAnswers: ["petrol"] },
        { id: "t6p2q20", number: 20, prompt: "Improvements in ______ battery technology have driven the recent EV resurgence.", acceptableAnswers: ["lithium-ion"] },
        { id: "t6p2q21", number: 21, prompt: "EV charging infrastructure is less widespread than the network of ______ built up over the last century.", acceptableAnswers: ["petrol stations"] },
        { id: "t6p2q22", number: 22, prompt: "Key battery materials such as lithium and ______ are geographically concentrated in few countries.", acceptableAnswers: ["cobalt"] },
        { id: "t6p2q23", number: 23, prompt: "Some governments have announced future ______ on new petrol and diesel vehicle sales.", acceptableAnswers: ["bans"] },
        { id: "t6p2q24", number: 24, prompt: "Critics argue current incentives disproportionately benefit ______ consumers.", acceptableAnswers: ["wealthier"] },
        { id: "t6p2q25", number: 25, prompt: "Many drivers without home charging rely on public ______ facilities, which remain limited.", acceptableAnswers: ["charging"] },
        { id: "t6p2q26", number: 26, prompt: "Most major manufacturers have committed to ______ significant parts of their vehicle lineups.", acceptableAnswers: ["electrify", "electrifying"] },
      ],
    },
  ],
};

const TEST6_P3 = {
  id: "t6-p3",
  title: "The Psychology of Procrastination",
  topicArea: "Psychology",
  difficulty: "Harder",
  paragraphs: [
    { label: "A", text: "Procrastination, the voluntary delay of an intended course of action despite expecting to be worse off as a result of the delay, is a remarkably common experience, with surveys suggesting that a substantial majority of people procrastinate to some degree, and a significant minority describe themselves as chronic procrastinators for whom delay causes genuine distress and impairment in academic, professional, or personal life. Despite its familiarity, procrastination has historically been widely misunderstood, often dismissed as a simple failure of time management or a character flaw reflecting laziness." },
    { label: "B", text: "Contemporary psychological research has substantially challenged this view, reframing procrastination primarily as a problem of emotional regulation rather than time management. According to this perspective, individuals procrastinate not because they fail to understand the importance of a task or lack planning skills, but because the task in question is associated with an unpleasant emotional state, such as anxiety, boredom, frustration, or self-doubt, and delay offers immediate, if short-lived, emotional relief from that negative feeling, even as it creates greater difficulty later." },
    { label: "C", text: "This emotional regulation framework helps explain a phenomenon well documented in procrastination research: individuals frequently possess perfectly adequate knowledge of effective time management techniques, yet continue to procrastinate regardless, since the underlying issue is not a deficit in planning knowledge but rather a difficulty in managing the emotional discomfort a task provokes. Consistent with this view, tasks that are perceived as particularly boring, difficult, ambiguous, or personally threatening, in the sense of risking a blow to self-esteem should the outcome prove disappointing, tend to be procrastinated on considerably more than tasks lacking these characteristics." },
    { label: "D", text: "Perfectionism represents a particularly well-studied contributor to procrastination, though the relationship is more nuanced than commonly assumed. Rather than perfectionism itself directly causing delay, researchers have found that it is specifically the fear of failing to meet one's own excessively high standards, and the associated anxiety this fear provokes, that drives procrastination in perfectionistic individuals, who may delay starting a task specifically to avoid confronting the possibility, however remote, that their effort might fall short of their own exacting expectations." },
    { label: "E", text: "Effective interventions for chronic procrastination, accordingly, tend to focus less on conventional time management strategies, such as scheduling tools or to-do lists, which address only the surface-level symptom rather than the underlying cause, and more on strategies targeting the underlying emotional and cognitive processes involved, including self-compassion training, which research suggests can paradoxically reduce procrastination by lowering the emotional stakes associated with task failure, and techniques for reducing a task's perceived difficulty or ambiguity by breaking it into smaller, more clearly defined, and less emotionally daunting component steps." },
  ],
  questionGroups: [
    {
      type: "ynng",
      instructions: "Do the following statements agree with the claims of the writer? Choose YES, NO or NOT GIVEN.",
      questions: [
        { id: "t6p3q27", number: 27, prompt: "A majority of people procrastinate to some degree.", correctAnswer: "YES" },
        { id: "t6p3q28", number: 28, prompt: "Procrastination was traditionally understood as primarily a time management problem.", correctAnswer: "YES" },
        { id: "t6p3q29", number: 29, prompt: "People who procrastinate always lack knowledge of effective time management techniques.", correctAnswer: "NO" },
        { id: "t6p3q30", number: 30, prompt: "Perfectionism directly causes procrastination in every case.", correctAnswer: "NO" },
        { id: "t6p3q31", number: 31, prompt: "Self-compassion training may help reduce procrastination.", correctAnswer: "YES" },
        { id: "t6p3q32", number: 32, prompt: "To-do lists are described as the most effective solution to chronic procrastination.", correctAnswer: "NO" },
      ],
    },
    {
      type: "short_answer",
      instructions: "Answer the questions below. Choose NO MORE THAN THREE WORDS from the passage for each answer.",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t6p3q33", number: 33, prompt: "What is procrastination primarily now understood by researchers to be a problem of?", acceptableAnswers: ["emotional regulation"] },
        { id: "t6p3q34", number: 34, prompt: "What immediate benefit does delaying a task provide, according to the passage?", acceptableAnswers: ["emotional relief", "relief"] },
        { id: "t6p3q35", number: 35, prompt: "What specifically drives procrastination in perfectionistic individuals, according to researchers?", acceptableAnswers: ["fear of failing", "the fear of failing"] },
        { id: "t6p3q36", number: 36, prompt: "What technique helps by breaking a task into smaller parts?", acceptableAnswers: ["reducing perceived difficulty", "breaking it into smaller steps"] },
      ],
    },
    {
      type: "completion",
      instructions: "Complete the summary below. Choose ONE WORD ONLY from the passage for each answer.",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Rethinking why we delay",
      summaryTemplate: "Procrastination was once seen mainly as a failure of time (37)______, but psychologists now understand it as a problem of emotional (38)______. People delay tasks that provoke negative feelings such as anxiety or (39)______, because delay offers short-term emotional relief. In perfectionists, procrastination is often driven by a fear of (40)______ to meet excessively high personal standards.",
      questions: [
        { id: "t6p3q37", number: 37, acceptableAnswers: ["management"] },
        { id: "t6p3q38", number: 38, acceptableAnswers: ["regulation"] },
        { id: "t6p3q39", number: 39, acceptableAnswers: ["boredom"] },
        { id: "t6p3q40", number: 40, acceptableAnswers: ["failing"] },
      ],
    },
  ],
};

const READING_TEST_6 = { id: "rtest-6", number: 6, passages: [TEST6_P1, TEST6_P2, TEST6_P3] };

/* ============================================================
   DATA: READING TEST 7
   ============================================================ */
const TEST7_P1 = {
  id: "t7-p1",
  title: "The Invention of Refrigeration",
  topicArea: "History",
  difficulty: "Easier",
  paragraphs: [
    { label: "A", text: "Before mechanical refrigeration became widely available, people relied on a variety of methods to preserve food and keep it cool, including salting, smoking, fermentation, and, in colder climates, simply storing food in naturally cool locations such as cellars or caves. In the nineteenth century, a substantial commercial industry emerged around harvesting natural ice from frozen lakes and rivers during winter, storing it in insulated ice houses, and shipping it, sometimes over considerable distances, for use throughout the warmer months." },
    { label: "B", text: "The scientific principles underlying mechanical refrigeration, involving the compression and expansion of a refrigerant gas to absorb and release heat, were understood by scientists by the early nineteenth century, but practical, reliable refrigeration machines did not emerge until several decades later. American inventor Jacob Perkins patented an early vapour-compression refrigeration system in 1834, though it was not until the 1850s and 1860s that more practical, commercially viable systems, developed independently by inventors including James Harrison in Australia and Ferdinand Carré in France, began to see genuine industrial application." },
    { label: "C", text: "Early commercial applications of mechanical refrigeration focused primarily on industries such as brewing, meatpacking, and the emerging international trade in perishable goods, rather than household use. Refrigerated shipping, in particular, transformed international food trade considerably, enabling, for instance, the export of meat from Australia and Argentina to European markets from the 1870s and 1880s onward, markets that had previously been effectively inaccessible to producers separated from consumers by weeks of ocean transport." },
    { label: "D", text: "Domestic, household refrigeration developed considerably later, with early home refrigerators, introduced commercially in the 1910s and 1920s, remaining expensive, bulky, and often unreliable compared to modern standards. Early refrigerants used in these systems, including ammonia, sulphur dioxide, and methyl chloride, were frequently toxic or flammable, leading to a number of documented accidents when refrigerant leaks occurred within enclosed domestic spaces, a genuine safety problem that spurred continued research into safer alternative refrigerants throughout the following decades." },
    { label: "E", text: "The development of chlorofluorocarbons, commonly known as CFCs, in the 1930s appeared to solve this safety problem, offering a stable, non-toxic, non-flammable refrigerant well suited to widespread domestic use, contributing significantly to refrigerators becoming standard household appliances across much of the developed world by the mid-twentieth century. It was not until decades later, in the 1970s and 1980s, that scientists discovered CFCs' previously unrecognised role in depleting the Earth's protective ozone layer, prompting international efforts, including the 1987 Montreal Protocol, to phase out their use in favour of less environmentally damaging alternative refrigerants." },
  ],
  questionGroups: [
    {
      type: "tfng",
      instructions: "Do the following statements agree with the information given in the passage? Choose TRUE, FALSE or NOT GIVEN.",
      questions: [
        { id: "t7p1q1", number: 1, prompt: "Before mechanical refrigeration, natural ice was harvested and stored commercially.", correctAnswer: "TRUE" },
        { id: "t7p1q2", number: 2, prompt: "Jacob Perkins developed the first commercially successful refrigeration system used worldwide.", correctAnswer: "FALSE" },
        { id: "t7p1q3", number: 3, prompt: "Refrigerated shipping enabled meat exports from Australia and Argentina to Europe.", correctAnswer: "TRUE" },
        { id: "t7p1q4", number: 4, prompt: "Early home refrigerators were cheaper than modern refrigerators.", correctAnswer: "FALSE" },
        { id: "t7p1q5", number: 5, prompt: "CFCs were found to be harmful to the ozone layer as soon as they were introduced in the 1930s.", correctAnswer: "FALSE" },
        { id: "t7p1q6", number: 6, prompt: "The Montreal Protocol was introduced in 1987.", correctAnswer: "TRUE" },
      ],
    },
    {
      type: "mc",
      instructions: "Choose the correct letter, A, B, C or D.",
      questions: [
        { id: "t7p1q7", number: 7, prompt: "Before mechanical refrigeration, food was commonly preserved using", options: ["freezing only", "salting, smoking, and fermentation", "chemical additives", "vacuum sealing"], correctAnswer: "salting, smoking, and fermentation" },
        { id: "t7p1q8", number: 8, prompt: "The scientific principles behind mechanical refrigeration were understood", options: ["after practical machines were built", "by the early nineteenth century, before practical machines existed", "only in the twentieth century", "by ancient civilisations"], correctAnswer: "by the early nineteenth century, before practical machines existed" },
        { id: "t7p1q9", number: 9, prompt: "Early commercial refrigeration applications focused mainly on", options: ["household kitchens", "brewing, meatpacking, and perishable goods trade", "hospitals", "space exploration"], correctAnswer: "brewing, meatpacking, and perishable goods trade" },
        { id: "t7p1q10", number: 10, prompt: "Early domestic refrigerants posed safety risks because they were often", options: ["too expensive", "toxic or flammable", "too heavy", "difficult to manufacture"], correctAnswer: "toxic or flammable" },
        { id: "t7p1q11", number: 11, prompt: "CFCs became popular refrigerants because they were", options: ["cheaper than alternatives", "stable, non-toxic, and non-flammable", "faster at cooling", "biodegradable"], correctAnswer: "stable, non-toxic, and non-flammable" },
        { id: "t7p1q12", number: 12, prompt: "The harmful environmental effect of CFCs was related to", options: ["water pollution", "the ozone layer", "soil contamination", "noise pollution"], correctAnswer: "the ozone layer" },
        { id: "t7p1q13", number: 13, prompt: "The Montreal Protocol aimed to", options: ["increase CFC production", "phase out harmful refrigerants", "regulate ice harvesting", "fund refrigeration research"], correctAnswer: "phase out harmful refrigerants" },
      ],
    },
  ],
};

const TEST7_P2 = {
  id: "t7-p2",
  title: "Coral Reef Bleaching and Climate Change",
  topicArea: "Environment",
  difficulty: "Moderate",
  paragraphs: [
    { label: "A", text: "Coral reefs, despite covering less than one percent of the ocean floor, support an estimated quarter of all known marine species, making them among the most biologically diverse ecosystems on Earth, frequently compared to tropical rainforests in terms of their ecological richness and complexity. This extraordinary biodiversity depends on a delicate symbiotic relationship between coral polyps, the small animals that build reef structures, and microscopic algae called zooxanthellae, which live within coral tissue and provide the coral with the majority of its energy through photosynthesis." },
    { label: "B", text: "Coral bleaching occurs when environmental stress, most commonly abnormally high water temperatures sustained over a period of days or weeks, causes coral polyps to expel their symbiotic algae. Since these algae also provide coral with most of its distinctive colour, their loss causes the coral to appear pale or entirely white, hence the term \"bleaching\". Bleached coral is not immediately dead; if favourable conditions return relatively quickly, coral can potentially recover by regaining its algae population, but prolonged bleaching, if stressful conditions persist for an extended period, frequently leads to coral death through starvation, since the coral loses its primary energy source." },
    { label: "C", text: "Mass coral bleaching events, affecting extensive reef systems simultaneously across large geographic areas, have increased markedly in both frequency and severity in recent decades, closely tracking rising global ocean temperatures associated with climate change. The Great Barrier Reef off the coast of Australia, the world's largest coral reef system, has experienced several severe, well-documented mass bleaching events since 1998, with events in 2016, 2017, and 2020 proving particularly damaging and, notably, occurring closer together in time than historical patterns would have suggested likely, offering reefs less time to recover between successive stress events." },
    { label: "D", text: "Beyond rising baseline ocean temperatures, coral reefs face several additional, often compounding threats, including ocean acidification, a change in ocean chemistry driven by increased absorption of atmospheric carbon dioxide, which impairs coral's ability to build its calcium carbonate skeleton; localised pollution and sediment runoff from coastal development and agriculture; and physical damage from destructive fishing practices and increased coastal tourism activity in popular reef areas. These compounding pressures mean that individual reefs face multiple simultaneous stressors, considerably complicating conservation and management efforts that might otherwise successfully address any single threat in isolation." },
    { label: "E", text: "Conservation strategies currently being pursued include the establishment of marine protected areas that restrict damaging human activities, research into selectively breeding or genetically identifying coral strains that demonstrate greater natural heat tolerance, and, more experimentally, techniques such as coral gardening, in which coral fragments are grown in controlled nursery conditions before being transplanted onto damaged reef sections. Most marine scientists agree, however, that these targeted local interventions, while valuable and worth pursuing, cannot alone substitute for meaningful global action to reduce greenhouse gas emissions and thereby address the underlying climate-driven cause of increasingly frequent and severe mass bleaching events." },
  ],
  questionGroups: [
    {
      type: "matching_heading",
      options: [
        "Efforts being made to protect and restore damaged reefs",
        "Other pressures compounding the threat from rising temperatures",
        "The relationship that supports extraordinary reef biodiversity",
        "Increasingly frequent mass bleaching events on a major reef system",
        "What bleaching is and why it happens",
        "The discovery of coral reefs by early explorers",
        "Global trade in coral reef fish",
      ],
      questions: [
        { id: "t7p2q14", number: 14, prompt: "Paragraph A", correctAnswer: "iii" },
        { id: "t7p2q15", number: 15, prompt: "Paragraph B", correctAnswer: "v" },
        { id: "t7p2q16", number: 16, prompt: "Paragraph C", correctAnswer: "iv" },
        { id: "t7p2q17", number: 17, prompt: "Paragraph D", correctAnswer: "ii" },
        { id: "t7p2q18", number: 18, prompt: "Paragraph E", correctAnswer: "i" },
      ],
    },
    {
      type: "completion",
      instructions: "Complete the sentences below. Choose NO MORE THAN TWO WORDS from the passage for each answer.",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t7p2q19", number: 19, prompt: "Coral reefs support around a quarter of all known ______ species despite covering little ocean floor.", acceptableAnswers: ["marine"] },
        { id: "t7p2q20", number: 20, prompt: "Coral polyps rely on microscopic algae called ______ for most of their energy.", acceptableAnswers: ["zooxanthellae"] },
        { id: "t7p2q21", number: 21, prompt: "Bleaching is triggered mainly by abnormally high water ______ sustained over time.", acceptableAnswers: ["temperatures"] },
        { id: "t7p2q22", number: 22, prompt: "The world's largest coral reef system is the ______, located off Australia.", acceptableAnswers: ["great barrier reef", "Great Barrier Reef"] },
        { id: "t7p2q23", number: 23, prompt: "Increased absorption of carbon dioxide causes ocean ______, which harms coral skeletons.", acceptableAnswers: ["acidification"] },
        { id: "t7p2q24", number: 24, prompt: "Marine ______ areas restrict damaging human activities to help protect reefs.", acceptableAnswers: ["protected"] },
        { id: "t7p2q25", number: 25, prompt: "In coral gardening, fragments are grown in nursery conditions before being ______ onto damaged reefs.", acceptableAnswers: ["transplanted"] },
        { id: "t7p2q26", number: 26, prompt: "Most scientists agree local interventions cannot replace global action to reduce greenhouse gas ______.", acceptableAnswers: ["emissions"] },
      ],
    },
  ],
};

const TEST7_P3 = {
  id: "t7-p3",
  title: "Behavioural Economics and Consumer Choice",
  topicArea: "Economics",
  difficulty: "Harder",
  paragraphs: [
    { label: "A", text: "Traditional economic theory has long rested on the assumption that individuals behave as rational actors, consistently making decisions that maximise their own self-interest based on complete information and stable preferences. Behavioural economics, an interdisciplinary field combining insights from psychology and economics that gained significant academic prominence from the 1970s onward, has systematically challenged this assumption, demonstrating through extensive experimental research that actual human decision-making frequently deviates from strict rationality in predictable, systematic ways." },
    { label: "B", text: "One particularly influential concept emerging from this field is loss aversion, the empirically well-documented tendency for people to experience the pain of a loss as psychologically more intense than the pleasure derived from an equivalent gain. Experimental research suggests that, on average, losses are felt approximately twice as intensely as equivalently sized gains, a phenomenon with significant practical implications for consumer behaviour, including the demonstrated tendency of consumers to hold onto poorly performing investments longer than rational analysis would recommend, simply to avoid psychologically confirming and realising a loss." },
    { label: "C", text: "Retailers and marketers have proven adept at applying behavioural economics insights, sometimes described as \"choice architecture\", to influence consumer decisions, frequently without consumers' full conscious awareness that their choices are being deliberately shaped. Common techniques include strategically framing prices to appear more attractive, such as pricing an item at $9.99 rather than the psychologically similar $10.00; deliberately offering a conspicuously expensive \"decoy\" option primarily to make a genuinely targeted mid-priced option appear more reasonable and attractive by comparison; and setting subscription services or additional add-on options as pre-selected defaults, since research consistently demonstrates that consumers are considerably more likely to stick with whatever default option is presented to them rather than actively opting out." },
    { label: "D", text: "The concept of \"choice overload\", the empirical finding that presenting consumers with an excessive number of options can paradoxically reduce satisfaction and decision-making confidence rather than enhancing it, represents a further significant departure from traditional economic assumptions, which had generally presumed that more available choice was straightforwardly and unambiguously beneficial to rational consumers. A frequently cited study found that shoppers presented with a smaller selection of jam varieties were, counterintuitively, considerably more likely to make an actual purchase than those presented with a substantially larger selection, despite reporting greater initial interest when browsing the larger selection." },
    { label: "E", text: "Critics of applying behavioural economics insights to consumer marketing raise legitimate ethical concerns about the deliberate exploitation of predictable psychological biases for primarily commercial gain, arguing that such practices can verge uncomfortably close to manipulation rather than legitimate persuasion, particularly when deployed against vulnerable consumer populations less equipped to critically recognise and resist these subtle influence techniques. Proponents counter that choice architecture is, in an important sense, genuinely unavoidable in practice, since products and services must inevitably be presented and structured in some particular way, and argue that the same well-documented behavioural insights can equally be deployed toward positive, prosocial ends, such as encouraging healthier consumer choices or higher rates of retirement savings." },
  ],
  questionGroups: [
    {
      type: "matching_ending",
      instructions: "Complete each sentence with the correct ending, A–H, below.",
      options: [
        "people to feel losses more intensely than equivalent gains.",
        "individuals always act rationally to maximise self-interest.",
        "make a mid-priced option seem more attractive by comparison.",
        "more options can reduce satisfaction rather than increase it.",
        "led to more actual purchases than a larger one.",
        "it is impossible to present choices without some structure.",
        "consumers always prefer the largest possible selection.",
        "governments should ban all forms of marketing.",
      ],
      questions: [
        { id: "t7p3q27", number: 27, prompt: "Traditional economic theory assumes that", correctAnswer: "individuals always act rationally to maximise self-interest." },
        { id: "t7p3q28", number: 28, prompt: "Loss aversion describes the tendency for", correctAnswer: "people to feel losses more intensely than equivalent gains." },
        { id: "t7p3q29", number: 29, prompt: "Decoy pricing options are designed to", correctAnswer: "make a mid-priced option seem more attractive by comparison." },
        { id: "t7p3q30", number: 30, prompt: "Choice overload research suggests that", correctAnswer: "more options can reduce satisfaction rather than increase it." },
        { id: "t7p3q31", number: 31, prompt: "The jam study found that a smaller selection", correctAnswer: "led to more actual purchases than a larger one." },
        { id: "t7p3q32", number: 32, prompt: "Proponents of choice architecture argue that", correctAnswer: "it is impossible to present choices without some structure." },
      ],
    },
    {
      type: "short_answer",
      instructions: "Answer the questions below. Choose NO MORE THAN THREE WORDS from the passage for each answer.",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t7p3q33", number: 33, prompt: "What field combines psychology and economics to study decision-making?", acceptableAnswers: ["behavioural economics", "behavioral economics"] },
        { id: "t7p3q34", number: 34, prompt: "Approximately how much more intensely are losses felt compared to equivalent gains?", acceptableAnswers: ["twice", "twice as intensely"] },
        { id: "t7p3q35", number: 35, prompt: "What term describes deliberately structuring choices to influence decisions?", acceptableAnswers: ["choice architecture"] },
        { id: "t7p3q36", number: 36, prompt: "What ethical concern do critics raise about applying behavioural economics to marketing?", acceptableAnswers: ["manipulation"] },
      ],
    },
    {
      type: "completion",
      instructions: "Complete the summary below. Choose ONE WORD ONLY from the passage for each answer.",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "How behavioural economics challenges old assumptions",
      summaryTemplate: "Behavioural economics challenges the traditional assumption that people always act (37)______. One key concept, loss aversion, shows that losses feel more painful than equivalent (38)______. Retailers use techniques such as decoy pricing and default options to influence consumer (39)______, often without full awareness. Research on choice overload shows that offering too many options can reduce customer (40)______ rather than improve it.",
      questions: [
        { id: "t7p3q37", number: 37, acceptableAnswers: ["rationally"] },
        { id: "t7p3q38", number: 38, acceptableAnswers: ["gains"] },
        { id: "t7p3q39", number: 39, acceptableAnswers: ["decisions"] },
        { id: "t7p3q40", number: 40, acceptableAnswers: ["satisfaction"] },
      ],
    },
  ],
};

const READING_TEST_7 = { id: "rtest-7", number: 7, passages: [TEST7_P1, TEST7_P2, TEST7_P3] };

/* ============================================================
   DATA: READING TEST 8
   ============================================================ */
const TEST8_P1 = {
  id: "t8-p1",
  title: "The History of the Olympic Games",
  topicArea: "History",
  difficulty: "Easier",
  paragraphs: [
    { label: "A", text: "The ancient Olympic Games, held at Olympia in southwestern Greece in honour of the god Zeus, are traditionally dated to 776 BCE, though some historians believe informal athletic competitions at the site may have taken place even earlier. Held every four years, a period the Greeks termed an \"Olympiad\", the ancient games eventually grew to include a range of events such as running, wrestling, boxing, and chariot racing, drawing competitors and spectators from across the Greek world." },
    { label: "B", text: "Participation in the ancient games was restricted to free-born Greek men; women were generally barred even from attending as spectators, on penalty of death according to some historical accounts, with one notable exception being a separate athletic festival held in honour of the goddess Hera. The games held such cultural significance in ancient Greece that a sacred truce, theoretically suspending conflicts between rival Greek city-states, was traditionally observed for their duration, allowing athletes and spectators to travel safely to and from Olympia." },
    { label: "C", text: "The ancient games continued for well over a thousand years before being formally suppressed in 393 CE by Roman Emperor Theodosius I, who viewed the games as a pagan festival incompatible with the empire's Christian religious identity following Christianity's establishment as the state religion. The site of Olympia was subsequently abandoned and gradually fell into ruin, with its exact location eventually being largely forgotten until archaeological excavations beginning in the nineteenth century rediscovered and began systematically documenting the ancient site." },
    { label: "D", text: "The modern Olympic Games were revived in 1896, largely through the efforts of French educator Pierre de Coubertin, who envisioned an international athletic competition intended to promote peace and mutual understanding between nations through sporting competition rather than military conflict. The first modern games, held fittingly in Athens, featured 241 athletes from 14 nations, a modest scale by contemporary standards, considering that recent Summer Olympic Games have featured well over 10,000 athletes representing more than 200 countries and territories." },
    { label: "E", text: "The modern Olympic movement has faced considerable challenges and controversies throughout its history, including two full cancellations due to the First and Second World Wars, periodic international boycotts reflecting broader geopolitical tensions, most notably during the Cold War era, persistent and recurring doping scandals undermining competitive fairness, and, more recently, growing scrutiny of the substantial financial and infrastructure costs host cities incur, costs which have led several potential host cities to withdraw their candidacy bids in recent Olympic cycles, citing concerns about long-term economic burden." },
  ],
  questionGroups: [
    {
      type: "tfng",
      instructions: "Do the following statements agree with the information given in the passage? Choose TRUE, FALSE or NOT GIVEN.",
      questions: [
        { id: "t8p1q1", number: 1, prompt: "Women could freely attend the ancient Olympic Games as spectators.", correctAnswer: "FALSE" },
        { id: "t8p1q2", number: 2, prompt: "A sacred truce was traditionally observed during the ancient games.", correctAnswer: "TRUE" },
        { id: "t8p1q3", number: 3, prompt: "The ancient games were suppressed by a Roman emperor for religious reasons.", correctAnswer: "TRUE" },
        { id: "t8p1q4", number: 4, prompt: "The first modern Olympic Games were held in Paris.", correctAnswer: "FALSE" },
        { id: "t8p1q5", number: 5, prompt: "The first modern games featured more athletes than recent Summer Olympics.", correctAnswer: "FALSE" },
        { id: "t8p1q6", number: 6, prompt: "Every host city has been eager to host the Olympics in recent years.", correctAnswer: "FALSE" },
      ],
    },
    {
      type: "mc",
      instructions: "Choose the correct letter, A, B, C or D.",
      questions: [
        { id: "t8p1q7", number: 7, prompt: "The ancient Olympic Games were traditionally dated to", options: ["393 CE", "1896 CE", "776 BCE", "500 BCE"], correctAnswer: "776 BCE" },
        { id: "t8p1q8", number: 8, prompt: "The ancient games were held", options: ["annually", "every four years", "every ten years", "only once"], correctAnswer: "every four years" },
        { id: "t8p1q9", number: 9, prompt: "The ancient games were suppressed by", options: ["Pierre de Coubertin", "Theodosius I", "Zeus", "the Greek government"], correctAnswer: "Theodosius I" },
        { id: "t8p1q10", number: 10, prompt: "The modern Olympic Games were revived largely due to the efforts of", options: ["a Greek king", "Pierre de Coubertin", "Theodosius I", "an international committee alone"], correctAnswer: "Pierre de Coubertin" },
        { id: "t8p1q11", number: 11, prompt: "The first modern games were held in", options: ["Rome", "Paris", "Athens", "London"], correctAnswer: "Athens" },
        { id: "t8p1q12", number: 12, prompt: "Modern Olympic cancellations have occurred due to", options: ["financial issues only", "the First and Second World Wars", "weather conditions", "lack of athletes"], correctAnswer: "the First and Second World Wars" },
        { id: "t8p1q13", number: 13, prompt: "Recent concerns about hosting the Olympics relate mainly to", options: ["lack of interest from athletes", "financial and infrastructure costs", "rule changes", "climate only"], correctAnswer: "financial and infrastructure costs" },
      ],
    },
  ],
};

const TEST8_P2 = {
  id: "t8-p2",
  title: "The Science of Vaccines",
  topicArea: "Science",
  difficulty: "Moderate",
  paragraphs: [
    { label: "A", text: "Vaccination works by training the immune system to recognise and effectively combat a specific pathogen, such as a virus or bacterium, without requiring the individual to first experience the full, potentially serious illness that pathogen naturally causes. This is typically achieved by exposing the immune system to a harmless component or weakened, inactivated version of the pathogen, prompting the immune system to develop antibodies and specialised memory cells capable of recognising and rapidly responding to that specific pathogen should genuine future exposure occur." },
    { label: "B", text: "Several distinct vaccine technologies have been developed and refined over time. Live attenuated vaccines use a weakened form of the actual pathogen, generally capable of triggering a particularly strong and durable immune response but generally unsuitable for individuals with significantly compromised immune systems. Inactivated vaccines use a killed version of the pathogen, generally producing a somewhat weaker immune response requiring booster doses to maintain adequate long-term protection, but offering a strong safety profile suitable for a broader range of individuals. More recently, mRNA vaccines, which gained particular prominence and public attention during the COVID-19 pandemic, work through a substantially different mechanism, delivering genetic instructions that direct the body's own cells to temporarily produce a harmless viral protein fragment, which then effectively triggers the desired immune response." },
    { label: "C", text: "The concept of herd immunity, in which a sufficiently high proportion of a population becomes immune to a given disease, either through vaccination or prior infection, thereby indirectly protecting even unvaccinated individuals by substantially reducing the pathogen's overall opportunities to spread within that population, represents an important public health rationale underlying widespread vaccination campaigns. The specific vaccination threshold required to achieve herd immunity varies considerably depending on how inherently contagious a particular disease is; highly contagious diseases such as measles generally require a vaccination coverage rate exceeding ninety percent of the population to reliably prevent sustained transmission." },
    { label: "D", text: "Vaccine safety is rigorously and extensively evaluated through a multi-phase clinical trial process before any vaccine receives regulatory approval, followed by continued, ongoing safety monitoring after widespread public deployment to detect any rare adverse effects that larger-scale, real-world use might reveal but that smaller pre-approval clinical trials, involving comparatively limited numbers of participants, may not have been statistically positioned to reliably detect. Despite this genuinely extensive and multi-layered safety evaluation process, vaccine hesitancy, a reluctance or outright refusal to vaccinate despite ready vaccine availability, remains a significant and persistent public health challenge in many countries and communities worldwide." },
    { label: "E", text: "Public health researchers attribute vaccine hesitancy to a range of interconnected factors, including understandable historical mistrust of medical institutions among certain communities, frequently rooted in well-documented past instances of genuine medical mistreatment or unethical experimentation; the rapid and largely unchecked spread of misinformation, particularly via social media platforms; and a phenomenon sometimes described as victim of its own success, in which declining visible rates of a particular disease, achieved precisely because of successful vaccination campaigns, paradoxically reduces public perception of that disease's genuine ongoing severity and risk, thereby also reducing perceived urgency around continued vaccination." },
  ],
  questionGroups: [
    {
      type: "matching_heading",
      options: [
        "Different approaches to vaccine design",
        "Why vaccinating enough people protects even the unvaccinated",
        "The reasons behind reluctance to get vaccinated",
        "How the immune system is trained to fight disease",
        "Testing vaccines for safety before and after approval",
        "The discovery of the first vaccine in history",
        "International cooperation on vaccine distribution",
      ],
      questions: [
        { id: "t8p2q14", number: 14, prompt: "Paragraph A", correctAnswer: "iv" },
        { id: "t8p2q15", number: 15, prompt: "Paragraph B", correctAnswer: "i" },
        { id: "t8p2q16", number: 16, prompt: "Paragraph C", correctAnswer: "ii" },
        { id: "t8p2q17", number: 17, prompt: "Paragraph D", correctAnswer: "v" },
        { id: "t8p2q18", number: 18, prompt: "Paragraph E", correctAnswer: "iii" },
      ],
    },
    {
      type: "completion",
      instructions: "Complete the sentences below. Choose NO MORE THAN TWO WORDS from the passage for each answer.",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t8p2q19", number: 19, prompt: "Vaccines prompt the immune system to develop antibodies and specialised ______ cells.", acceptableAnswers: ["memory"] },
        { id: "t8p2q20", number: 20, prompt: "______ vaccines use a weakened form of the actual pathogen.", acceptableAnswers: ["live attenuated"] },
        { id: "t8p2q21", number: 21, prompt: "Inactivated vaccines often require ______ doses to maintain long-term protection.", acceptableAnswers: ["booster"] },
        { id: "t8p2q22", number: 22, prompt: "mRNA vaccines deliver genetic instructions that direct cells to produce a viral protein ______.", acceptableAnswers: ["fragment"] },
        { id: "t8p2q23", number: 23, prompt: "Measles requires vaccination coverage exceeding ______ percent to prevent sustained transmission.", acceptableAnswers: ["ninety", "90"] },
        { id: "t8p2q24", number: 24, prompt: "Vaccines undergo a multi-phase ______ trial process before approval.", acceptableAnswers: ["clinical"] },
        { id: "t8p2q25", number: 25, prompt: "Reluctance to vaccinate despite availability is known as vaccine ______.", acceptableAnswers: ["hesitancy"] },
        { id: "t8p2q26", number: 26, prompt: "Misinformation spreads rapidly, particularly via ______ platforms.", acceptableAnswers: ["social media"] },
      ],
    },
  ],
};

const TEST8_P3 = {
  id: "t8-p3",
  title: "The Architecture of Ancient Rome's Aqueducts",
  topicArea: "History",
  difficulty: "Harder",
  paragraphs: [
    { label: "A", text: "The engineering achievements of ancient Rome's aqueduct system, an extensive network ultimately delivering water across considerable distances to the city of Rome and numerous other settlements throughout the Roman Empire, remain genuinely remarkable even by modern standards, particularly given the comparatively limited surveying and construction technology available to Roman engineers at the time. The first major Roman aqueduct, the Aqua Appia, was constructed in 312 BCE, with the system subsequently expanding considerably over the following several centuries to include eleven major aqueducts supplying the city of Rome alone by the height of the empire." },
    { label: "B", text: "Roman aqueducts relied fundamentally on gravity rather than any form of mechanical pumping to move water, requiring engineers to calculate and maintain an extremely precise, gradual downward gradient, generally only a matter of centimetres of elevation drop per kilometre of channel length, over sometimes very considerable distances of tens or even over a hundred kilometres. Achieving and maintaining this level of precision without modern surveying instruments required considerable engineering ingenuity, employing specialised tools such as the chorobates, a levelling instrument utilising a water-filled channel to accurately establish and verify a true horizontal reference line across the landscape." },
    { label: "C", text: "Contrary to popular modern conception, the majority of an aqueduct's total length typically ran underground, in enclosed channels following the natural contours of the surrounding landscape, rather than along the visually striking elevated arched sections most commonly associated with Roman aqueducts in modern popular imagination, sections such as the well-preserved Pont du Gard in southern France. These prominent elevated sections were constructed specifically where the local terrain necessitated crossing a valley, river, or other significant depression while still maintaining the aqueduct's carefully calculated and precisely consistent downward gradient throughout its entire length." },
    { label: "D", text: "Upon reaching a city, aqueduct water was typically distributed via a structure known as a castellum, essentially a distribution tank from which water was then channelled through an extensive network of lead or, less commonly, ceramic pipes to public fountains, ordinary Roman baths, and, for a select and wealthy few able to afford the associated fees, private residences. Public fountains generally received priority for water allocation over private residential connections, reflecting Roman authorities' explicit civic value that water access should, at least in principle, be broadly available to the general public rather than functioning as an exclusive luxury reserved solely for the wealthy elite." },
    { label: "E", text: "The technical sophistication of Roman aqueduct engineering was not fully matched again in Europe for well over a thousand years following the empire's eventual decline, with many aqueducts, remarkably, remaining at least partially functional for a considerable period even after formal, centralised Roman administration and maintenance of the system had ceased entirely. Modern archaeological and engineering analysis of surviving aqueduct remains continues to reveal new and sometimes surprising details about the sophistication of Roman surveying, hydraulic, and construction techniques, techniques that were subsequently lost for centuries in much of post-Roman Europe before eventually being independently rediscovered or reinvented much later." },
  ],
  questionGroups: [
    {
      type: "matching_ending",
      instructions: "Complete each sentence with the correct ending, A–H, below.",
      options: [
        "gravity rather than mechanical pumping.",
        "establish an accurate horizontal reference line.",
        "ran underground rather than above ground.",
        "terrain required crossing a valley or depression.",
        "received priority for water allocation over private homes.",
        "for well over a thousand years after Rome's decline.",
        "was built entirely from ceramic pipes.",
        "was constructed within a single decade.",
      ],
      questions: [
        { id: "t8p3q27", number: 27, prompt: "Roman aqueducts moved water using", correctAnswer: "gravity rather than mechanical pumping." },
        { id: "t8p3q28", number: 28, prompt: "The chorobates was a tool used to", correctAnswer: "establish an accurate horizontal reference line." },
        { id: "t8p3q29", number: 29, prompt: "Most of an aqueduct's length", correctAnswer: "ran underground rather than above ground." },
        { id: "t8p3q30", number: 30, prompt: "Elevated arched sections were built specifically where", correctAnswer: "terrain required crossing a valley or depression." },
        { id: "t8p3q31", number: 31, prompt: "Public fountains generally", correctAnswer: "received priority for water allocation over private homes." },
        { id: "t8p3q32", number: 32, prompt: "Roman aqueduct engineering was not matched in Europe", correctAnswer: "for well over a thousand years after Rome's decline." },
      ],
    },
    {
      type: "short_answer",
      instructions: "Answer the questions below. Choose NO MORE THAN THREE WORDS from the passage for each answer.",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t8p3q33", number: 33, prompt: "What was the name of the first major Roman aqueduct, built in 312 BCE?", acceptableAnswers: ["aqua appia", "the aqua appia"] },
        { id: "t8p3q34", number: 34, prompt: "How many major aqueducts eventually supplied the city of Rome?", acceptableAnswers: ["eleven", "11"] },
        { id: "t8p3q35", number: 35, prompt: "What is the name of the well-preserved elevated aqueduct section located in southern France?", acceptableAnswers: ["pont du gard", "the pont du gard"] },
        { id: "t8p3q36", number: 36, prompt: "What was the distribution tank called that received aqueduct water upon reaching a city?", acceptableAnswers: ["castellum", "a castellum"] },
      ],
    },
    {
      type: "completion",
      instructions: "Complete the summary below. Choose ONE WORD ONLY from the passage for each answer.",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Engineering the Roman water supply",
      summaryTemplate: "Roman aqueducts moved water using (37)______ alone, requiring engineers to maintain an extremely precise downward gradient over long distances. Tools such as the chorobates helped ensure this level of (38)______. Most aqueduct channels ran (39)______, with elevated arched sections built only where necessary. Upon reaching a city, water passed through a distribution tank before reaching fountains, baths, and, for wealthier residents, private (40)______.",
      questions: [
        { id: "t8p3q37", number: 37, acceptableAnswers: ["gravity"] },
        { id: "t8p3q38", number: 38, acceptableAnswers: ["precision", "accuracy"] },
        { id: "t8p3q39", number: 39, acceptableAnswers: ["underground"] },
        { id: "t8p3q40", number: 40, acceptableAnswers: ["residences", "homes"] },
      ],
    },
  ],
};

const READING_TEST_8 = { id: "rtest-8", number: 8, passages: [TEST8_P1, TEST8_P2, TEST8_P3] };

/* ============================================================
   DATA: READING TEST 9
   ============================================================ */
const TEST9_P1 = {
  id: "t9-p1",
  title: "The History of the Umbrella",
  topicArea: "History",
  difficulty: "Easier",
  paragraphs: [
    { label: "A", text: "Devices for providing shelter from sun and rain have existed for thousands of years, with early evidence of umbrella-like objects appearing in ancient Egyptian, Assyrian, Greek, and Chinese art and artefacts, some dating back over three thousand years. In most of these ancient societies, however, the umbrella functioned primarily as a parasol, shielding the wearer from sun rather than rain, and was frequently reserved for royalty or high-status individuals as a symbol of rank rather than a practical everyday tool available to the general population." },
    { label: "B", text: "China is generally credited with the earliest development of waterproof umbrellas suitable for use in rain, achieved by treating paper or silk canopies with wax or lacquer. This innovation, dated to at least the first few centuries CE, allowed the umbrella to serve a genuinely practical function beyond sun protection, and the design subsequently spread along trade routes to other parts of Asia before eventually reaching Europe considerably later." },
    { label: "C", text: "In much of Europe, the umbrella remained primarily associated with women and considered a somewhat effeminate accessory for men well into the eighteenth century, a perception that English philanthropist Jonas Hanway is often credited with challenging. Hanway carried and used an umbrella publicly in London for roughly thirty years, and although he faced considerable ridicule initially, including from horse-drawn carriage drivers who saw the umbrella as a threat to their custom in wet weather, his persistence is often cited as instrumental in gradually making umbrella use socially acceptable for men." },
    { label: "D", text: "The modern folding umbrella, incorporating a collapsible metal frame that could be compactly stored, developed through a series of nineteenth and twentieth-century innovations. Samuel Fox's development of the steel-ribbed umbrella frame in 1852 significantly improved durability and reduced weight compared to earlier whalebone or wooden rib designs, while further twentieth-century innovations introduced telescoping shafts, allowing umbrellas to collapse into a considerably more compact and portable size than earlier fixed-length designs permitted." },
    { label: "E", text: "Contemporary umbrella design continues to evolve, with manufacturers experimenting with wind-resistant vented canopies designed to prevent inversion during strong gusts, and, more recently, smart umbrellas incorporating features such as weather-forecast connectivity or Bluetooth-enabled tracking to help owners locate misplaced umbrellas, addressing what surveys suggest is a remarkably common problem, given how frequently umbrellas are reported lost or left behind by their owners." },
  ],
  questionGroups: [
    {
      type: "tfng",
      questions: [
        { id: "t9p1q1", number: 1, prompt: "Umbrella-like objects have existed for thousands of years.", correctAnswer: "TRUE" },
        { id: "t9p1q2", number: 2, prompt: "In ancient societies, umbrellas were mainly used to protect against rain.", correctAnswer: "FALSE" },
        { id: "t9p1q3", number: 3, prompt: "China is credited with developing the first waterproof umbrellas.", correctAnswer: "TRUE" },
        { id: "t9p1q4", number: 4, prompt: "Jonas Hanway faced no criticism for using an umbrella in public.", correctAnswer: "FALSE" },
        { id: "t9p1q5", number: 5, prompt: "Samuel Fox's steel-ribbed frame was heavier than earlier designs.", correctAnswer: "FALSE" },
        { id: "t9p1q6", number: 6, prompt: "Smart umbrellas can include Bluetooth tracking features.", correctAnswer: "TRUE" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t9p1q7", number: 7, prompt: "In ancient societies, umbrellas were often a symbol of", options: ["poverty", "rank or status", "religious devotion", "military rank"], correctAnswer: "rank or status" },
        { id: "t9p1q8", number: 8, prompt: "China's waterproof umbrellas were made practical by treating canopies with", options: ["rubber", "wax or lacquer", "cotton", "leather"], correctAnswer: "wax or lacquer" },
        { id: "t9p1q9", number: 9, prompt: "Jonas Hanway is credited with", options: ["inventing the umbrella", "making umbrella use socially acceptable for men", "inventing the folding frame", "founding an umbrella company"], correctAnswer: "making umbrella use socially acceptable for men" },
        { id: "t9p1q10", number: 10, prompt: "Who opposed Hanway's public umbrella use?", options: ["the government", "horse-drawn carriage drivers", "the church", "other philanthropists"], correctAnswer: "horse-drawn carriage drivers" },
        { id: "t9p1q11", number: 11, prompt: "Samuel Fox's 1852 innovation involved", options: ["a telescoping shaft", "a steel-ribbed frame", "a waterproof canopy", "a wind vent"], correctAnswer: "a steel-ribbed frame" },
        { id: "t9p1q12", number: 12, prompt: "Telescoping shafts allowed umbrellas to become", options: ["heavier", "more compact and portable", "more expensive", "less durable"], correctAnswer: "more compact and portable" },
        { id: "t9p1q13", number: 13, prompt: "According to the passage, a common modern problem with umbrellas is that they are", options: ["too fragile", "frequently lost", "too expensive", "ineffective in wind"], correctAnswer: "frequently lost" },
      ],
    },
  ],
};

const TEST9_P2 = {
  id: "t9-p2",
  title: "Desalination Technology",
  topicArea: "Technology",
  difficulty: "Moderate",
  paragraphs: [
    { label: "A", text: "Desalination, the process of removing dissolved salts and other minerals from seawater or brackish water to produce fresh water suitable for drinking or irrigation, has become an increasingly significant water source for regions facing chronic freshwater scarcity, particularly arid coastal areas where conventional freshwater sources such as rivers, lakes, or groundwater are insufficient to meet growing population and agricultural demands." },
    { label: "B", text: "Two primary desalination technologies currently dominate the industry: thermal distillation and reverse osmosis. Thermal distillation methods work by heating seawater until it evaporates, leaving dissolved salts behind, then condensing the resulting water vapour to collect fresh water. Reverse osmosis, by contrast, forces seawater under high pressure through semi-permeable membranes fine enough to block salt molecules while allowing water molecules to pass through, a method that has become increasingly dominant globally due to generally lower energy requirements compared to thermal approaches." },
    { label: "C", text: "Despite its evident benefits for water-scarce regions, desalination carries significant environmental and economic costs. The process remains considerably more energy-intensive than conventional water treatment, contributing to higher operational costs and, where that energy derives from fossil fuels, increased greenhouse gas emissions. Additionally, the concentrated salty byproduct, known as brine, must be carefully disposed of, since returning it directly to the ocean at high concentrations near the outflow point can significantly harm local marine ecosystems if not adequately diluted or otherwise managed." },
    { label: "D", text: "Countries such as Saudi Arabia, Israel, and Australia have invested heavily in large-scale desalination infrastructure, driven by pressing freshwater scarcity concerns and, in some cases, considerable national wealth from other sectors enabling substantial capital investment. Israel, in particular, is frequently cited as a notable success story, with desalination now supplying a substantial proportion of the country's domestic water needs, significantly reducing its historical dependence on increasingly strained natural freshwater sources such as the Sea of Galilee." },
    { label: "E", text: "Ongoing research aims to reduce desalination's environmental footprint and cost, including improvements to membrane efficiency that reduce the energy required for reverse osmosis, increased integration of renewable energy sources such as solar power to offset emissions, and improved brine management techniques, including exploring commercial uses for extracted minerals. Some researchers remain cautious, however, that even with continued technological improvement, desalination is likely to remain best suited as a supplementary water source for particularly water-stressed regions rather than a universal solution to global freshwater scarcity given its persistently higher costs relative to conventional sources." },
  ],
  questionGroups: [
    {
      type: "matching_heading",
      options: [
        "Ongoing efforts to make desalination more sustainable",
        "Comparing the two main desalination technologies",
        "A general introduction to why desalination is used",
        "Examples of countries that rely heavily on desalination",
        "The environmental and financial costs of desalination",
        "The discovery of salt removal by ancient civilisations",
        "International agreements on shared water resources",
      ],
      questions: [
        { id: "t9p2q14", number: 14, prompt: "Paragraph A", correctAnswer: "iii" },
        { id: "t9p2q15", number: 15, prompt: "Paragraph B", correctAnswer: "ii" },
        { id: "t9p2q16", number: 16, prompt: "Paragraph C", correctAnswer: "v" },
        { id: "t9p2q17", number: 17, prompt: "Paragraph D", correctAnswer: "iv" },
        { id: "t9p2q18", number: 18, prompt: "Paragraph E", correctAnswer: "i" },
      ],
    },
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t9p2q19", number: 19, prompt: "______ osmosis forces seawater through membranes that block salt molecules.", acceptableAnswers: ["reverse"] },
        { id: "t9p2q20", number: 20, prompt: "Thermal distillation involves heating seawater until it ______.", acceptableAnswers: ["evaporates"] },
        { id: "t9p2q21", number: 21, prompt: "The concentrated salty byproduct of desalination is known as ______.", acceptableAnswers: ["brine"] },
        { id: "t9p2q22", number: 22, prompt: "Israel's desalination reduces dependence on strained sources like the ______.", acceptableAnswers: ["sea of galilee", "Sea of Galilee"] },
        { id: "t9p2q23", number: 23, prompt: "Researchers are working to improve ______ efficiency to reduce energy needs.", acceptableAnswers: ["membrane"] },
        { id: "t9p2q24", number: 24, prompt: "Integrating ______ energy such as solar power could offset desalination's emissions.", acceptableAnswers: ["renewable"] },
        { id: "t9p2q25", number: 25, prompt: "Desalination is likely to remain a ______ water source rather than a universal solution.", acceptableAnswers: ["supplementary"] },
        { id: "t9p2q26", number: 26, prompt: "Reverse osmosis has become dominant due to generally lower ______ requirements.", acceptableAnswers: ["energy"] },
      ],
    },
  ],
};

const TEST9_P3 = {
  id: "t9-p3",
  title: "The Ethics of Artificial Intelligence in Hiring",
  topicArea: "Ethics",
  difficulty: "Harder",
  paragraphs: [
    { label: "A", text: "The use of artificial intelligence systems to screen job applicants, rank candidates, or even conduct initial interviews has expanded rapidly across many industries in recent years, driven by promises of increased efficiency, reduced administrative burden, and, proponents argue, the potential to reduce certain forms of human bias inherent in traditional hiring processes conducted entirely by human recruiters and hiring managers." },
    { label: "B", text: "AI hiring tools typically operate by analysing patterns in historical hiring data, resumes, or, in more advanced systems, video interview responses, including facial expressions, speech patterns, and word choice, to predict which candidates are most likely to succeed in a given role based on characteristics shared with previously successful employees. Proponents argue that, properly designed, such systems can process applications more consistently and rapidly than human reviewers, potentially reducing the disproportionate influence that reviewer fatigue, mood, or unconscious personal preferences can have on manual hiring decisions." },
    { label: "C", text: "Critics, however, raise serious and well-documented concerns about algorithmic bias. Since AI systems are trained on historical hiring data, they risk learning and subsequently perpetuating, or in some cases actively amplifying, existing patterns of discrimination present in that historical data, even when protected characteristics such as gender or ethnicity are not explicitly provided to the algorithm as an input, since other, seemingly neutral data points can inadvertently function as reliable proxies for these characteristics in practice. A widely publicised example involved an AI recruiting tool that was found to systematically downgrade resumes containing the word \"women's\", such as references to \"women's chess club\", apparently having learned this pattern from a historical dataset reflecting a hiring process that had itself favoured male candidates." },
    { label: "D", text: "A further significant concern involves the frequent lack of transparency and explainability in many AI hiring systems, particularly those employing complex machine learning models sometimes described as \"black boxes\", where even the system's own developers may struggle to fully explain precisely why a particular candidate was rejected or ranked poorly by the algorithm. This opacity creates substantial practical difficulties for rejected candidates seeking to understand, meaningfully contest, or appeal an adverse hiring decision, and for regulators attempting to verify a system's compliance with existing anti-discrimination employment law." },
    { label: "E", text: "In response to these mounting concerns, some jurisdictions have begun introducing specific regulations governing the use of AI in employment decisions, requiring, for example, mandatory bias audits of hiring algorithms before deployment, or explicit disclosure to candidates when AI has meaningfully influenced a hiring decision affecting them. Advocates for continued AI adoption in hiring argue that, rather than abandoning these promising technologies entirely, the appropriate response is continued refinement combined with robust regulatory oversight, human review of consequential decisions, and rigorous ongoing bias auditing, contending that carefully designed and properly monitored AI systems could, in principle, ultimately prove fairer than entirely unaided human judgment, which is itself demonstrably subject to well-documented forms of unconscious bias." },
  ],
  questionGroups: [
    {
      type: "ynng",
      questions: [
        { id: "t9p3q27", number: 27, prompt: "All AI hiring tools explicitly use candidates' gender or ethnicity as direct inputs.", correctAnswer: "NO" },
        { id: "t9p3q28", number: 28, prompt: "AI systems can learn and repeat biases present in historical hiring data.", correctAnswer: "YES" },
        { id: "t9p3q29", number: 29, prompt: "Complex machine learning systems are always fully explainable by their own developers.", correctAnswer: "NO" },
        { id: "t9p3q30", number: 30, prompt: "Some jurisdictions now require bias audits of hiring algorithms before use.", correctAnswer: "YES" },
        { id: "t9p3q31", number: 31, prompt: "Advocates believe AI hiring tools should be abandoned entirely due to bias concerns.", correctAnswer: "NO" },
        { id: "t9p3q32", number: 32, prompt: "Human hiring decisions are described in the passage as entirely free of bias.", correctAnswer: "NO" },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t9p3q33", number: 33, prompt: "What do proponents claim AI hiring tools can reduce, compared to traditional hiring?", acceptableAnswers: ["human bias", "bias"] },
        { id: "t9p3q34", number: 34, prompt: "What word in a resume was an AI tool found to systematically downgrade?", acceptableAnswers: ["women's", "\"women's\""] },
        { id: "t9p3q35", number: 35, prompt: "What term describes AI systems whose decision-making process is difficult to explain?", acceptableAnswers: ["black boxes", "black box"] },
        { id: "t9p3q36", number: 36, prompt: "What is required of some hiring algorithms before they can be deployed, according to new regulations?", acceptableAnswers: ["bias audits", "mandatory bias audits"] },
      ],
    },
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Weighing AI in recruitment",
      summaryTemplate: "AI hiring tools are increasingly used to screen job applicants, promising greater (37)______ and, according to supporters, reduced human bias. However, critics warn that AI systems can learn and repeat (38)______ found in historical hiring data, sometimes even without being given protected characteristics directly. Many AI systems also lack (39)______, making it hard to understand why a candidate was rejected. In response, some governments now require bias (40)______ before hiring algorithms can be used.",
      questions: [
        { id: "t9p3q37", number: 37, acceptableAnswers: ["efficiency"] },
        { id: "t9p3q38", number: 38, acceptableAnswers: ["discrimination", "bias"] },
        { id: "t9p3q39", number: 39, acceptableAnswers: ["transparency"] },
        { id: "t9p3q40", number: 40, acceptableAnswers: ["audits"] },
      ],
    },
  ],
};

const READING_TEST_9 = { id: "rtest-9", number: 9, passages: [TEST9_P1, TEST9_P2, TEST9_P3] };

/* ============================================================
   DATA: READING TEST 10
   ============================================================ */
const TEST10_P1 = {
  id: "t10-p1",
  title: "The Origins of Chess",
  topicArea: "History",
  difficulty: "Easier",
  paragraphs: [
    { label: "A", text: "The exact origins of chess remain a subject of some historical debate, but most historians trace the game's earliest ancestor to northern India around the sixth century CE, where a strategy game known as chaturanga was played on an eight-by-eight grid, featuring pieces representing four divisions of the ancient Indian military: infantry, cavalry, elephants, and chariotry, corresponding roughly to the pawns, knights, bishops, and rooks of the modern game." },
    { label: "B", text: "From India, the game spread westward into Persia, where it became known as shatranj, and eastward into China and Southeast Asia, where distinct regional variants developed independently over subsequent centuries, including xiangqi in China and shogi in Japan, each featuring board layouts, piece movements, and gameplay conventions that diverged considerably from what eventually became the standardised Western form of chess familiar today." },
    { label: "C", text: "Following the Islamic conquest of Persia in the seventh century, shatranj was adopted and further spread throughout the expanding Islamic world, reaching Spain and southern Europe by around the ninth or tenth century through Moorish influence. Medieval Europeans gradually adapted the game further, most significantly during the late fifteenth century, when several rule changes dramatically increased the mobility and power of certain pieces, particularly the queen, which had previously been one of the weakest pieces on the board but was transformed into the most powerful, a change so significant that this modernised version was sometimes referred to at the time as \"mad queen chess.\"" },
    { label: "D", text: "The nineteenth century saw chess evolve from primarily a pastime of the leisured and educated classes into an increasingly organised competitive activity, with the first officially recognised international chess tournament held in London in 1851, won by German player Adolf Anderssen. This period also saw the establishment of formal chess clubs, published opening theory, and increasingly standardised competition rules, laying important groundwork for chess's development into a rigorously studied competitive discipline with codified international rules and ratings." },
    { label: "E", text: "In the twentieth and twenty-first centuries, chess has been profoundly shaped by computing technology, culminating in IBM's Deep Blue computer defeating reigning world champion Garry Kasparov in a widely publicised 1997 match, a landmark moment often cited as symbolically significant in the broader history of artificial intelligence research. Since that watershed moment, chess engines have continued to improve dramatically, reaching a level of play now considerably beyond that of even the strongest human grandmasters, fundamentally transforming how serious players study, prepare for, and analyse the game at every level of competition." },
  ],
  questionGroups: [
    {
      type: "tfng",
      questions: [
        { id: "t10p1q1", number: 1, prompt: "Chess is believed to have originated in northern India.", correctAnswer: "TRUE" },
        { id: "t10p1q2", number: 2, prompt: "Chaturanga featured pieces based on four divisions of the ancient Indian military.", correctAnswer: "TRUE" },
        { id: "t10p1q3", number: 3, prompt: "Chinese and Japanese chess variants developed identically to Western chess.", correctAnswer: "FALSE" },
        { id: "t10p1q4", number: 4, prompt: "The queen was always the most powerful piece in chess.", correctAnswer: "FALSE" },
        { id: "t10p1q5", number: 5, prompt: "The first international chess tournament was held in London.", correctAnswer: "TRUE" },
        { id: "t10p1q6", number: 6, prompt: "Deep Blue defeated Garry Kasparov in a match held in 1997.", correctAnswer: "TRUE" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t10p1q7", number: 7, prompt: "Chaturanga was played on a grid of what size?", options: ["6x6", "8x8", "10x10", "12x12"], correctAnswer: "8x8" },
        { id: "t10p1q8", number: 8, prompt: "Shatranj was the name given to chess in", options: ["China", "Persia", "Japan", "Spain"], correctAnswer: "Persia" },
        { id: "t10p1q9", number: 9, prompt: "Shatranj spread to Spain and southern Europe mainly through", options: ["Chinese traders", "Moorish influence", "English colonists", "Roman conquest"], correctAnswer: "Moorish influence" },
        { id: "t10p1q10", number: 10, prompt: "The rule change in the fifteenth century most significantly increased the power of", options: ["the king", "the queen", "the rook", "the pawn"], correctAnswer: "the queen" },
        { id: "t10p1q11", number: 11, prompt: "The first officially recognised international chess tournament was won by", options: ["Garry Kasparov", "Adolf Anderssen", "an IBM computer", "a Persian player"], correctAnswer: "Adolf Anderssen" },
        { id: "t10p1q12", number: 12, prompt: "Deep Blue was developed by", options: ["Microsoft", "IBM", "Google", "a university research team"], correctAnswer: "IBM" },
        { id: "t10p1q13", number: 13, prompt: "According to the passage, modern chess engines now play", options: ["worse than average players", "about the same as grandmasters", "beyond the level of the strongest grandmasters", "only in simplified formats"], correctAnswer: "beyond the level of the strongest grandmasters" },
      ],
    },
  ],
};

const TEST10_P2 = {
  id: "t10-p2",
  title: "Ocean Plastic Pollution",
  topicArea: "Environment",
  difficulty: "Moderate",
  paragraphs: [
    { label: "A", text: "An estimated eight million metric tonnes of plastic waste enters the world's oceans annually, originating from a combination of sources including improperly managed land-based waste, industrial fishing equipment lost or discarded at sea, and microplastics shed from synthetic textiles during routine washing, accumulating over time in vast ocean regions and posing a growing threat to marine ecosystems, wildlife, and, increasingly, human health through the food chain." },
    { label: "B", text: "Much publicised attention has focused on large oceanic accumulation zones such as the Great Pacific Garbage Patch, a region of the North Pacific Ocean where converging ocean currents concentrate floating debris, though the popular characterisation of these zones as solid, visible islands of trash is somewhat misleading; in reality, such regions typically consist of widely dispersed plastic fragments, many too small to be easily visible, spread across a vast area of open ocean rather than forming a dense, continuous, visually obvious mass." },
    { label: "C", text: "Plastic debris poses multiple, distinct threats to marine life. Larger plastic items can entangle marine animals, restricting movement or causing injury, while many species mistake plastic fragments for food, leading to internal injury, false satiation that discourages genuine feeding, and, in severe cases, starvation despite an apparently full stomach. Over time, larger plastic items break down through exposure to sunlight and wave action into progressively smaller microplastic particles, which have now been detected throughout the marine food web, from plankton to large predatory fish, and, more recently, in human blood and various human tissue samples, though the precise long-term health implications of this widespread human exposure remain an active and still incompletely understood area of ongoing scientific research." },
    { label: "D", text: "Addressing ocean plastic pollution requires action across multiple interconnected fronts. Improving waste management infrastructure in regions currently lacking adequate systems, particularly in rapidly developing coastal nations where waste management capacity has often failed to keep pace with rising plastic consumption, is widely considered essential, as is reducing overall plastic production and consumption, particularly of unnecessary single-use plastic items with genuinely available and practical alternatives. Extended producer responsibility schemes, which hold manufacturers at least partially financially and logistically responsible for the full end-of-life management of the products and packaging they produce, represent one increasingly widely adopted policy approach being pursued to shift incentives toward more sustainable product design." },
    { label: "E", text: "International cooperation has also increased considerably in recent years, exemplified by ongoing negotiations toward a legally binding United Nations treaty specifically addressing plastic pollution, an initiative supported by a large majority of United Nations member states, reflecting growing international recognition that ocean plastic pollution, given the inherently borderless nature of ocean currents, cannot be effectively addressed through fragmented national policies alone but instead genuinely requires coordinated global action to achieve meaningful, lasting reductions." },
  ],
  questionGroups: [
    {
      type: "matching_heading",
      options: [
        "The various ways plastic harms marine animals and potentially humans",
        "International efforts to agree a coordinated global response",
        "Correcting a common misconception about ocean garbage patches",
        "Scale and sources of plastic entering the ocean each year",
        "Policy approaches aimed at reducing plastic pollution at its source",
        "The discovery of plastic-eating bacteria",
        "Historical trends in global plastic production",
      ],
      questions: [
        { id: "t10p2q14", number: 14, prompt: "Paragraph A", correctAnswer: "iv" },
        { id: "t10p2q15", number: 15, prompt: "Paragraph B", correctAnswer: "iii" },
        { id: "t10p2q16", number: 16, prompt: "Paragraph C", correctAnswer: "i" },
        { id: "t10p2q17", number: 17, prompt: "Paragraph D", correctAnswer: "v" },
        { id: "t10p2q18", number: 18, prompt: "Paragraph E", correctAnswer: "ii" },
      ],
    },
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t10p2q19", number: 19, prompt: "An estimated ______ million metric tonnes of plastic enters oceans annually.", acceptableAnswers: ["eight"] },
        { id: "t10p2q20", number: 20, prompt: "The Great Pacific Garbage Patch is located in the ______ Ocean.", acceptableAnswers: ["north pacific", "North Pacific"] },
        { id: "t10p2q21", number: 21, prompt: "Larger plastic items can ______ marine animals, restricting their movement.", acceptableAnswers: ["entangle"] },
        { id: "t10p2q22", number: 22, prompt: "Over time, plastic breaks down into smaller ______ particles.", acceptableAnswers: ["microplastic"] },
        { id: "t10p2q23", number: 23, prompt: "Microplastics have been detected in human ______ and tissue samples.", acceptableAnswers: ["blood"] },
        { id: "t10p2q24", number: 24, prompt: "______ producer responsibility schemes hold manufacturers responsible for product end-of-life.", acceptableAnswers: ["extended"] },
        { id: "t10p2q25", number: 25, prompt: "Improving ______ infrastructure is considered essential in developing coastal nations.", acceptableAnswers: ["waste management"] },
        { id: "t10p2q26", number: 26, prompt: "The United Nations is negotiating a legally binding ______ on plastic pollution.", acceptableAnswers: ["treaty"] },
      ],
    },
  ],
};

const TEST10_P3 = {
  id: "t10-p3",
  title: "The Sociology of Social Media Influence",
  topicArea: "Sociology",
  difficulty: "Harder",
  paragraphs: [
    { label: "A", text: "The rise of social media platforms over the past two decades has fundamentally transformed patterns of social influence, giving rise to a new category of public figure, commonly termed the \"influencer\", whose capacity to shape audience opinions, purchasing behaviour, and cultural trends derives not from traditional institutional authority, celebrity status, or professional credentials, but rather from cultivated, ongoing parasocial relationships with a substantial online following built through sustained, seemingly authentic content creation." },
    { label: "B", text: "Sociologists have identified the concept of parasocial relationships, one-sided psychological bonds in which audience members feel a sense of genuine intimacy, familiarity, and connection with a media figure who, naturally, remains entirely unaware of that particular individual audience member's existence, as central to understanding influencer marketing's demonstrated effectiveness. Unlike traditional celebrity endorsements, which audiences frequently recognise and mentally discount as straightforwardly commercial, influencer recommendations often benefit from an implicit perception of personal authenticity and genuine trustworthiness, audiences reasoning, whether accurately or not, that a figure they feel they know personally is less likely to recommend a product they don't genuinely believe in themselves." },
    { label: "C", text: "This perceived authenticity, however, exists in genuine and increasing tension with the fundamentally commercial nature of much influencer content, given that many influencers derive substantial income from sponsored posts, brand partnerships, and affiliate marketing arrangements. Regulatory bodies in numerous countries have consequently introduced disclosure requirements mandating that influencers clearly and unambiguously identify sponsored content, though research examining actual compliance suggests these disclosure requirements are inconsistently followed in practice, and their genuine effectiveness in meaningfully altering audience perception and purchasing behaviour, even when properly and visibly disclosed, remains a matter of ongoing empirical debate among researchers." },
    { label: "D", text: "Beyond commercial influence, researchers have also raised more fundamental concerns about social media's broader psychological and sociological impact, particularly among younger users still undergoing key stages of identity development. Studies have documented associations between heavy social media use and increased social comparison, a well-established psychological tendency to evaluate oneself relative to others, which researchers argue may be significantly amplified by social media's tendency to present carefully curated, idealised representations of other users' lives, potentially fostering unrealistic expectations and, in some documented cases, measurably diminished self-esteem or wellbeing among frequent and heavy users." },
    { label: "E", text: "In response to these accumulating and increasingly well-documented concerns, some social media platforms have introduced design changes intended to mitigate potential harms, including hiding publicly visible \"like\" counts in certain contexts to reduce direct social comparison pressure, and algorithmic adjustments specifically aimed at reducing recommendation of content associated with negative body image or comparison. Critics, however, argue that such comparatively modest design interventions fail to meaningfully address the platforms' underlying business models, which remain fundamentally and structurally dependent on maximising sustained user engagement and time spent on the platform, creating a persistent and largely unresolved structural tension between platforms' genuine, publicly stated wellbeing commitments and their core underlying commercial incentive structures." },
  ],
  questionGroups: [
    {
      type: "matching_ending",
      options: [
        "cultivated relationships with an online following.",
        "a one-sided sense of intimacy with a media figure.",
        "they feel they know the influencer personally.",
        "are not always consistently followed in practice.",
        "increased social comparison and lower wellbeing.",
        "platforms remain dependent on maximising user engagement.",
        "traditional institutional authority and credentials.",
        "reduced advertising revenue for platforms.",
      ],
      questions: [
        { id: "t10p3q27", number: 27, prompt: "Influencers derive their influence primarily from", correctAnswer: "cultivated relationships with an online following." },
        { id: "t10p3q28", number: 28, prompt: "Parasocial relationships involve", correctAnswer: "a one-sided sense of intimacy with a media figure." },
        { id: "t10p3q29", number: 29, prompt: "Audiences often trust influencer recommendations more than celebrity endorsements because", correctAnswer: "they feel they know the influencer personally." },
        { id: "t10p3q30", number: 30, prompt: "Disclosure requirements for sponsored content", correctAnswer: "are not always consistently followed in practice." },
        { id: "t10p3q31", number: 31, prompt: "Heavy social media use has been linked to", correctAnswer: "increased social comparison and lower wellbeing." },
        { id: "t10p3q32", number: 32, prompt: "Critics argue platform design changes fail because", correctAnswer: "platforms remain dependent on maximising user engagement." },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t10p3q33", number: 33, prompt: "What term describes the one-sided bond audiences feel with a media figure?", acceptableAnswers: ["parasocial relationship", "parasocial relationships"] },
        { id: "t10p3q34", number: 34, prompt: "What tendency do researchers say social media may amplify, potentially harming self-esteem?", acceptableAnswers: ["social comparison"] },
        { id: "t10p3q35", number: 35, prompt: "What have some platforms hidden to reduce social comparison pressure?", acceptableAnswers: ["like counts", "\"like\" counts"] },
        { id: "t10p3q36", number: 36, prompt: "What do platforms' business models remain fundamentally dependent on, according to critics?", acceptableAnswers: ["user engagement", "maximising user engagement"] },
      ],
    },
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Why influencers hold sway",
      summaryTemplate: "Influencers derive their influence from cultivated online relationships rather than traditional (37)______. Audiences often perceive influencer recommendations as more (38)______ than celebrity endorsements, even though much influencer content is commercially motivated. Researchers have also linked heavy social media use to increased social (39)______, which may lower wellbeing among younger users. Although some platforms have introduced design changes, critics argue these fail to address platforms' dependence on user (40)______.",
      questions: [
        { id: "t10p3q37", number: 37, acceptableAnswers: ["authority", "credentials"] },
        { id: "t10p3q38", number: 38, acceptableAnswers: ["authentic"] },
        { id: "t10p3q39", number: 39, acceptableAnswers: ["comparison"] },
        { id: "t10p3q40", number: 40, acceptableAnswers: ["engagement"] },
      ],
    },
  ],
};

const READING_TEST_10 = { id: "rtest-10", number: 10, passages: [TEST10_P1, TEST10_P2, TEST10_P3] };

/* ============================================================
   DATA: READING TEST 11
   ============================================================ */
const TEST11_P1 = {
  id: "t11-p1",
  title: "The History of Currency and Coinage",
  topicArea: "History",
  difficulty: "Easier",
  paragraphs: [
    { label: "A", text: "Before the invention of coined money, ancient societies relied on various forms of barter and commodity exchange, using items such as livestock, grain, shells, or precious metals by weight as informal mediums of exchange. These early systems, while functional within small, close-knit communities, suffered from significant practical limitations, including the difficulty of dividing many commodities into precisely equal, standardised units and the inherent challenge of finding a trading partner who both possessed what one wanted and simultaneously wanted what one had to offer in return." },
    { label: "B", text: "The first true coins, standardised pieces of metal stamped with an official mark guaranteeing their weight and purity, are generally credited to the kingdom of Lydia, located in present-day western Turkey, around the seventh century BCE. Lydian coins were made from electrum, a naturally occurring alloy of gold and silver, and their officially guaranteed, standardised value represented a significant practical innovation over earlier informal weighed-metal exchange, considerably simplifying trade by removing the need to verify metal purity and weight for every individual transaction." },
    { label: "C", text: "The use of coinage spread rapidly from Lydia throughout the ancient Mediterranean world, with ancient Greek city-states, and later the Roman Empire, each developing their own extensive coinage systems, often prominently featuring rulers' portraits or important religious and civic imagery, functioning simultaneously as a practical medium of exchange and, importantly, as a powerful tool of political propaganda and messaging, since coins circulated extremely widely and were seen by a great many people across a ruler's territory and often well beyond it." },
    { label: "D", text: "Paper currency developed considerably later and, notably, independently in China, with the earliest documented forms emerging during the Tang dynasty around the seventh century CE, initially functioning primarily as promissory notes or certificates of deposit representing an underlying, more cumbersome value stored elsewhere, rather than as directly circulating currency in its own right. Paper money's more widespread use as an independently circulating currency developed further during the subsequent Song dynasty, driven partly by a practical shortage of copper for minting sufficient coins to meet the demands of a rapidly expanding commercial economy." },
    { label: "E", text: "Modern currency systems have evolved considerably further still, moving away from precious metal backing entirely, a transition largely completed in most major world economies by the mid-to-late twentieth century, toward fiat currency, in which a currency's value derives not from any physical backing commodity but rather from official government decree and, crucially, sustained collective public trust and confidence in the issuing government and its associated central banking and monetary institutions. This fundamental shift has afforded governments and central banks considerably greater flexibility in monetary policy, while also, some economists caution, introducing new categories of risk connected to inflation and currency stability that a metal-backed system had, by its physical nature, more inherently constrained." },
  ],
  questionGroups: [
    {
      type: "tfng",
      questions: [
        { id: "t11p1q1", number: 1, prompt: "Barter systems made it easy to find trading partners with matching needs.", correctAnswer: "FALSE" },
        { id: "t11p1q2", number: 2, prompt: "The first true coins are credited to the kingdom of Lydia.", correctAnswer: "TRUE" },
        { id: "t11p1q3", number: 3, prompt: "Lydian coins were made purely of gold.", correctAnswer: "FALSE" },
        { id: "t11p1q4", number: 4, prompt: "Ancient coins sometimes featured rulers' portraits.", correctAnswer: "TRUE" },
        { id: "t11p1q5", number: 5, prompt: "Paper currency first developed in Europe.", correctAnswer: "FALSE" },
        { id: "t11p1q6", number: 6, prompt: "Modern fiat currency is directly backed by gold reserves.", correctAnswer: "FALSE" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t11p1q7", number: 7, prompt: "Before coined money, ancient societies relied on", options: ["credit systems", "barter and commodity exchange", "digital currency", "government bonds"], correctAnswer: "barter and commodity exchange" },
        { id: "t11p1q8", number: 8, prompt: "The first true coins were made from", options: ["pure gold", "pure silver", "electrum", "bronze"], correctAnswer: "electrum" },
        { id: "t11p1q9", number: 9, prompt: "Coins served as a tool of political propaganda partly because", options: ["they were rare", "they circulated widely", "they were expensive", "they were illegal to copy"], correctAnswer: "they circulated widely" },
        { id: "t11p1q10", number: 10, prompt: "Early Chinese paper money functioned primarily as", options: ["direct currency", "promissory notes or certificates of deposit", "decorative art", "tax receipts"], correctAnswer: "promissory notes or certificates of deposit" },
        { id: "t11p1q11", number: 11, prompt: "Wider use of paper currency in China was partly driven by", options: ["a surplus of copper", "a shortage of copper for coins", "foreign trade demands", "religious requirements"], correctAnswer: "a shortage of copper for coins" },
        { id: "t11p1q12", number: 12, prompt: "Fiat currency derives its value from", options: ["gold backing", "government decree and public trust", "silver reserves", "international treaties"], correctAnswer: "government decree and public trust" },
        { id: "t11p1q13", number: 13, prompt: "According to the passage, fiat currency has introduced new risks related to", options: ["counterfeiting only", "inflation and currency stability", "transportation costs", "mining regulations"], correctAnswer: "inflation and currency stability" },
      ],
    },
  ],
};

const TEST11_P2 = {
  id: "t11-p2",
  title: "Permafrost Thaw and Methane Release",
  topicArea: "Environment",
  difficulty: "Moderate",
  paragraphs: [
    { label: "A", text: "Permafrost, ground that remains continuously frozen for at least two consecutive years, underlies approximately a quarter of exposed land in the Northern Hemisphere, spanning large areas of Siberia, Alaska, and northern Canada. Far from being simply frozen soil, permafrost contains vast quantities of organic carbon, the preserved remains of plants and animals accumulated and frozen over thousands of years, effectively locked away from the microbial decomposition processes that would otherwise steadily break this material down and release its stored carbon back into the atmosphere." },
    { label: "B", text: "As global temperatures rise due to climate change, permafrost across the Arctic is thawing at a rate significantly faster than scientists had generally anticipated even a decade or two ago. When permafrost thaws, previously frozen organic material becomes newly accessible to soil microbes, which begin actively decomposing it, releasing carbon dioxide and, particularly in oxygen-poor waterlogged conditions common in thawing permafrost landscapes, methane, a greenhouse gas considerably more potent than carbon dioxide at trapping atmospheric heat, albeit one that persists in the atmosphere for a comparatively shorter overall period before breaking down." },
    { label: "C", text: "Scientists have identified a particularly concerning feedback loop associated with this thawing process: as permafrost thaws and releases greenhouse gases, it contributes to further atmospheric warming, which in turn accelerates further permafrost thaw elsewhere, creating a self-reinforcing cycle that could, in principle, continue independently accelerating even if human greenhouse gas emissions were somehow substantially reduced or entirely halted, since the process becomes progressively self-sustaining once sufficiently underway across a large enough area." },
    { label: "D", text: "Beyond greenhouse gas release, permafrost thaw carries other significant, tangible consequences. Infrastructure built on previously stable permafrost, including roads, buildings, and pipelines constructed under the reasonable assumption of a permanently stable, frozen foundation, is increasingly experiencing structural damage as the previously solid ground beneath it becomes progressively unstable and prone to subsidence. Thawing permafrost can also release long-dormant pathogens previously preserved within the ice, and can additionally expose and erode ancient archaeological and palaeontological remains, including, in some notable and widely reported cases, remarkably well-preserved prehistoric animal remains such as mammoths." },
    { label: "E", text: "Current scientific estimates regarding the precise scale and timing of the permafrost carbon feedback's future contribution to overall climate change remain subject to considerable ongoing uncertainty, reflecting the sheer complexity of accurately modelling the numerous interacting factors involved. Nonetheless, most climate scientists broadly agree that permafrost thaw represents a genuinely significant and likely still underappreciated risk meriting substantially more attention, research investment, and monitoring than it has historically received, given the sheer scale of carbon potentially at stake within permafrost globally, which some estimates suggest may considerably exceed the total quantity of carbon currently present in the Earth's atmosphere." },
  ],
  questionGroups: [
    {
      type: "matching_heading",
      options: [
        "A self-reinforcing cycle that concerns scientists",
        "The scale of carbon stored within frozen ground",
        "Physical and archaeological consequences of thawing ground",
        "Continuing uncertainty about the future scale of this risk",
        "How thawing releases greenhouse gases into the atmosphere",
        "International funding for permafrost research stations",
        "The history of human settlement in Arctic regions",
      ],
      questions: [
        { id: "t11p2q14", number: 14, prompt: "Paragraph A", correctAnswer: "ii" },
        { id: "t11p2q15", number: 15, prompt: "Paragraph B", correctAnswer: "v" },
        { id: "t11p2q16", number: 16, prompt: "Paragraph C", correctAnswer: "i" },
        { id: "t11p2q17", number: 17, prompt: "Paragraph D", correctAnswer: "iii" },
        { id: "t11p2q18", number: 18, prompt: "Paragraph E", correctAnswer: "iv" },
      ],
    },
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t11p2q19", number: 19, prompt: "Permafrost underlies about a ______ of exposed land in the Northern Hemisphere.", acceptableAnswers: ["quarter"] },
        { id: "t11p2q20", number: 20, prompt: "Permafrost contains vast quantities of organic ______ from preserved plant and animal remains.", acceptableAnswers: ["carbon"] },
        { id: "t11p2q21", number: 21, prompt: "In waterlogged conditions, thawing permafrost can release ______, a potent greenhouse gas.", acceptableAnswers: ["methane"] },
        { id: "t11p2q22", number: 22, prompt: "Scientists have identified a concerning ______ loop linked to permafrost thaw.", acceptableAnswers: ["feedback"] },
        { id: "t11p2q23", number: 23, prompt: "Infrastructure such as roads and buildings can experience structural ______ as permafrost thaws.", acceptableAnswers: ["damage"] },
        { id: "t11p2q24", number: 24, prompt: "Thawing permafrost can release long-dormant ______ previously preserved in the ice.", acceptableAnswers: ["pathogens"] },
        { id: "t11p2q25", number: 25, prompt: "Thawing has exposed well-preserved remains of prehistoric animals such as ______.", acceptableAnswers: ["mammoths"] },
        { id: "t11p2q26", number: 26, prompt: "Estimates suggest permafrost carbon may exceed the carbon currently in Earth's ______.", acceptableAnswers: ["atmosphere"] },
      ],
    },
  ],
};

const TEST11_P3 = {
  id: "t11-p3",
  title: "The Neuroscience of Language Acquisition in Children",
  topicArea: "Neuroscience",
  difficulty: "Harder",
  paragraphs: [
    { label: "A", text: "Children acquire their native language with a speed, apparent ease, and consistency that has long fascinated researchers, typically progressing from babbling to single words to complex, grammatically sophisticated sentences within just a few short years, seemingly without requiring the explicit, formal grammatical instruction that adults generally need when consciously learning a foreign language later in life as older learners." },
    { label: "B", text: "Linguist Noam Chomsky's influential theory of universal grammar, proposed in the mid-twentieth century, argued that humans possess an innate, biologically hardwired capacity for language, a species-specific cognitive faculty that provides children with an inbuilt template of grammatical structures common across all human languages, which is then rapidly and efficiently filled in with the specific vocabulary and particular grammatical rules of whatever language or languages a child happens to be regularly exposed to during their early development. This theory helped explain the striking observation that children across dramatically different cultures and languages tend to reach major language development milestones in a broadly similar sequence and at broadly similar ages." },
    { label: "C", text: "Contemporary neuroscience research has identified a developmental window, often termed a critical or sensitive period, during which the brain appears to be particularly, and perhaps uniquely, receptive to language acquisition. Studies of children who experienced unusual, severe early linguistic deprivation, whether due to profound isolation, undetected significant hearing impairment, or other unusual and unfortunate early-life circumstances, suggest that language learned after this developmental window closes, generally estimated to occur sometime around puberty, though the precise boundaries remain genuinely debated among researchers, is frequently acquired markedly less completely and less proficiently than language learned during early childhood." },
    { label: "D", text: "Brain imaging research has substantially advanced understanding of which specific neural regions are involved in language processing, consistently identifying Broca's area, generally associated primarily with language production and grammatical processing, and Wernicke's area, generally associated primarily with language comprehension, as particularly central to typical language function, though contemporary research increasingly emphasises that language processing engages considerably more distributed and complex neural networks than earlier, simpler models focused narrowly on these two specific regions had previously suggested or fully captured." },
    { label: "E", text: "Bilingual language acquisition presents researchers with additional layers of genuine complexity and continues to generate active scientific debate. While some earlier researchers once worried that early exposure to two languages simultaneously might meaningfully delay or otherwise impair a child's overall language development, contemporary research has largely, though not entirely unanimously, dispelled this particular concern, generally finding that bilingual children reach major language milestones within a broadly normal developmental range, while potentially additionally gaining measurable cognitive advantages in certain specific domains, such as enhanced cognitive flexibility and improved executive function, capacities plausibly linked to the ongoing mental practice of actively managing and switching between two distinct linguistic systems from an early age." },
  ],
  questionGroups: [
    {
      type: "matching_ending",
      options: [
        "without needing explicit formal grammar instruction.",
        "humans have an innate, biologically hardwired capacity for language.",
        "a developmental window when language learning is most effective.",
        "language production and grammatical processing.",
        "delay or impair overall language development.",
        "bilingual children reach milestones within a normal range.",
        "language comprehension exclusively.",
        "adults learn foreign languages faster than children.",
      ],
      questions: [
        { id: "t11p3q27", number: 27, prompt: "Children typically acquire their native language", correctAnswer: "without needing explicit formal grammar instruction." },
        { id: "t11p3q28", number: 28, prompt: "Chomsky's theory of universal grammar proposed that", correctAnswer: "humans have an innate, biologically hardwired capacity for language." },
        { id: "t11p3q29", number: 29, prompt: "The critical period refers to", correctAnswer: "a developmental window when language learning is most effective." },
        { id: "t11p3q30", number: 30, prompt: "Broca's area is generally associated with", correctAnswer: "language production and grammatical processing." },
        { id: "t11p3q31", number: 31, prompt: "Early bilingual exposure was once thought to", correctAnswer: "delay or impair overall language development." },
        { id: "t11p3q32", number: 32, prompt: "Contemporary research on bilingualism has largely found that", correctAnswer: "bilingual children reach milestones within a normal range." },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t11p3q33", number: 33, prompt: "Who proposed the theory of universal grammar?", acceptableAnswers: ["noam chomsky", "chomsky"] },
        { id: "t11p3q34", number: 34, prompt: "What brain region is generally associated with language comprehension?", acceptableAnswers: ["wernicke's area", "wernicke's"] },
        { id: "t11p3q35", number: 35, prompt: "Around what life stage is the critical period generally estimated to close?", acceptableAnswers: ["puberty"] },
        { id: "t11p3q36", number: 36, prompt: "What cognitive capacities may bilingual children gain, according to some research?", acceptableAnswers: ["cognitive flexibility", "cognitive flexibility and executive function"] },
      ],
    },
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "How children learn to speak",
      summaryTemplate: "Children acquire language rapidly, often without needing explicit (37)______ instruction. Chomsky's theory of universal grammar proposed that humans have an innate capacity for (38)______. Neuroscience research has identified a critical period during which the brain is especially receptive to learning; language learned after this window closes is often less (39)______. Brain imaging shows that Broca's and Wernicke's areas are central to language, though processing involves wider neural (40)______.",
      questions: [
        { id: "t11p3q37", number: 37, acceptableAnswers: ["grammar", "grammatical"] },
        { id: "t11p3q38", number: 38, acceptableAnswers: ["language"] },
        { id: "t11p3q39", number: 39, acceptableAnswers: ["complete", "proficient"] },
        { id: "t11p3q40", number: 40, acceptableAnswers: ["networks"] },
      ],
    },
  ],
};

const READING_TEST_11 = { id: "rtest-11", number: 11, passages: [TEST11_P1, TEST11_P2, TEST11_P3] };

/* ============================================================
   DATA: READING TEST 12
   ============================================================ */
const TEST12_P1 = {
  id: "t12-p1",
  title: "The Invention of the Telephone",
  topicArea: "History",
  difficulty: "Easier",
  paragraphs: [
    { label: "A", text: "The question of who truly invented the telephone remains a subject of surprisingly persistent historical dispute, though Alexander Graham Bell is most widely and popularly credited with the invention, having been awarded the first official United States patent for the device on 7 March 1876. Bell, a Scottish-born scientist and teacher of the deaf who had emigrated to Canada and later the United States, had been experimenting for several years with methods of transmitting sound electrically, initially motivated by his professional interest in improving communication technologies for deaf individuals." },
    { label: "B", text: "Bell's patent application arrived at the United States patent office mere hours before a rival inventor, Elisha Gray, filed a formal notice, known as a caveat, describing a broadly similar telephone device he had also independently developed. This remarkably close timing has fuelled lasting historical controversy and considerable scholarly debate regarding whether Bell may have had improper access to details of Gray's competing design before finalising and filing his own successful patent application, an allegation Bell consistently and firmly denied throughout his life." },
    { label: "C", text: "The famous first successful telephone call, in which Bell reportedly said to his assistant Thomas Watson, working in an adjacent room, \"Mr Watson, come here, I want to see you,\" is traditionally dated to 10 March 1876, just days after Bell's patent had been granted. This brief but historic first message, whether recorded with complete accuracy by later accounts or not, has become deeply embedded in popular accounts and cultural memory of the telephone's invention, frequently retold in textbooks and popular histories of technology." },
    { label: "D", text: "Early telephone systems required a physical human operator to manually connect calls using a switchboard, a labour-intensive arrangement that limited the potential efficiency, speed, and eventual scale of telephone networks as they grew. The invention of automatic telephone exchanges toward the end of the nineteenth century, which could route calls electromechanically without requiring constant, continuous human intervention for every single call, represented a crucial subsequent technological development that ultimately enabled the telephone network to expand dramatically to serve a much larger number of users efficiently." },
    { label: "E", text: "The telephone's subsequent global adoption proceeded at a markedly uneven pace across different countries and regions, generally correlating fairly closely with each country's broader levels of economic development, existing infrastructure investment, and population density. Some historians further argue that, quite unlike the printing press or the steam engine before it, the telephone's particular social significance lay less in any single transformative invention moment and more in its cumulative, gradual effect over subsequent decades on fundamentally reshaping how people communicated across distance, meaningfully compressing effective social and business distances between previously isolated individuals and communities in ways not fully appreciated or anticipated at the time of its initial introduction." },
  ],
  questionGroups: [
    {
      type: "tfng",
      questions: [
        { id: "t12p1q1", number: 1, prompt: "Alexander Graham Bell was awarded the first official US patent for the telephone.", correctAnswer: "TRUE" },
        { id: "t12p1q2", number: 2, prompt: "Bell was originally motivated by an interest in improving communication for deaf individuals.", correctAnswer: "TRUE" },
        { id: "t12p1q3", number: 3, prompt: "Elisha Gray filed his patent caveat before Bell filed his patent.", correctAnswer: "FALSE" },
        { id: "t12p1q4", number: 4, prompt: "Bell admitted to having accessed Gray's design before filing his patent.", correctAnswer: "FALSE" },
        { id: "t12p1q5", number: 5, prompt: "Early telephone systems required manual operators to connect calls.", correctAnswer: "TRUE" },
        { id: "t12p1q6", number: 6, prompt: "The telephone was adopted at the same pace in every country.", correctAnswer: "FALSE" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t12p1q7", number: 7, prompt: "Bell was awarded his telephone patent on", options: ["10 March 1876", "7 March 1876", "1888", "1901"], correctAnswer: "7 March 1876" },
        { id: "t12p1q8", number: 8, prompt: "Elisha Gray's competing filing was known as a", options: ["patent", "caveat", "licence", "trademark"], correctAnswer: "caveat" },
        { id: "t12p1q9", number: 9, prompt: "Bell's famous first phone call was made to", options: ["Elisha Gray", "Thomas Watson", "a patent officer", "his father"], correctAnswer: "Thomas Watson" },
        { id: "t12p1q10", number: 10, prompt: "Automatic telephone exchanges removed the need for", options: ["electricity", "constant human operators", "physical wires", "patents"], correctAnswer: "constant human operators" },
        { id: "t12p1q11", number: 11, prompt: "Telephone adoption speed generally correlated with a country's", options: ["climate", "economic development and infrastructure", "population age", "language"], correctAnswer: "economic development and infrastructure" },
        { id: "t12p1q12", number: 12, prompt: "Some historians argue the telephone's significance lay mainly in its", options: ["single invention moment", "gradual cumulative effect over decades", "military applications", "impact on the printing industry"], correctAnswer: "gradual cumulative effect over decades" },
        { id: "t12p1q13", number: 13, prompt: "Bell was originally from", options: ["the United States", "Canada", "Scotland", "England"], correctAnswer: "Scotland" },
      ],
    },
  ],
};

const TEST12_P2 = {
  id: "t12-p2",
  title: "3D Printing in Medicine",
  topicArea: "Technology",
  difficulty: "Moderate",
  paragraphs: [
    { label: "A", text: "Three-dimensional printing, a manufacturing process that builds physical objects layer by layer from a digital design file, has moved well beyond its origins in industrial prototyping to find an increasingly significant and rapidly expanding range of applications within medicine, offering the potential for highly customised solutions precisely tailored to individual patients' unique anatomy in ways traditional, standardised manufacturing methods have historically struggled to achieve cost-effectively." },
    { label: "B", text: "One of the most well-established medical applications involves the production of custom prosthetics and orthotic devices. Using data derived from medical scans of an individual patient's limb or affected body part, manufacturers can now produce prosthetic devices precisely fitted to that specific patient's exact anatomy, often at considerably lower cost and with substantially faster turnaround time than traditional prosthetic manufacturing methods typically allow, a benefit of particular practical significance for growing children, who require frequent prosthetic replacement and adjustment as they continue to grow." },
    { label: "C", text: "More advanced applications currently under active research and development include bioprinting, an emerging and still largely experimental technique in which living cells, combined with a supportive structural scaffold material, are precisely printed layer by layer in an effort to eventually create functional replacement tissue or, in the more ambitious longer-term goal driving much current research, entire transplantable organs. While fully functional, clinically viable printed organs remain, by most researchers' own realistic assessment, still some considerable distance away from routine widespread clinical use, researchers have already achieved genuine success printing simpler tissue structures such as skin grafts and, in more limited and controlled contexts, sections of cartilage." },
    { label: "D", text: "Beyond prosthetics and tissue engineering, 3D printing has also found valuable application in surgical planning, particularly for complex procedures involving unusual or difficult anatomy. By printing physical, tangible models directly based on a specific patient's own medical imaging data, surgeons can physically examine and rehearse an upcoming procedure beforehand, potentially improving surgical precision, reducing operating time, and better anticipating unexpected complications that two-dimensional scans alone might not adequately reveal." },
    { label: "E", text: "Despite these promising and rapidly expanding applications, significant challenges remain before 3D printing can achieve truly widespread routine use throughout medicine. Regulatory approval processes for novel patient-specific medical devices can be lengthy and complex, since traditional regulatory frameworks were generally designed around mass-produced, standardised devices rather than individually customised ones. Consistent quality control across highly individualised printed devices also presents genuine ongoing challenges, and the specialised equipment and materials required remain costly enough to limit widespread adoption in many healthcare settings, particularly in lower-resource contexts." },
  ],
  questionGroups: [
    {
      type: "matching_heading",
      options: [
        "Long-term ambitions and current limitations of tissue printing",
        "How 3D printing enables highly personalised medical devices",
        "A broad introduction to 3D printing's growing medical role",
        "Using printed models to prepare for complex surgery",
        "Regulatory and practical challenges facing wider medical adoption",
        "The history of 3D printing in industrial prototyping",
        "Cost comparisons between 3D printing and traditional manufacturing",
      ],
      questions: [
        { id: "t12p2q14", number: 14, prompt: "Paragraph A", correctAnswer: "iii" },
        { id: "t12p2q15", number: 15, prompt: "Paragraph B", correctAnswer: "ii" },
        { id: "t12p2q16", number: 16, prompt: "Paragraph C", correctAnswer: "i" },
        { id: "t12p2q17", number: 17, prompt: "Paragraph D", correctAnswer: "iv" },
        { id: "t12p2q18", number: 18, prompt: "Paragraph E", correctAnswer: "v" },
      ],
    },
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t12p2q19", number: 19, prompt: "3D printing builds objects ______ from a digital design file.", acceptableAnswers: ["layer by layer"] },
        { id: "t12p2q20", number: 20, prompt: "Custom prosthetics are made using data from medical ______ of a patient's limb.", acceptableAnswers: ["scans"] },
        { id: "t12p2q21", number: 21, prompt: "Faster, cheaper custom prosthetics particularly benefit growing ______, who need frequent replacements.", acceptableAnswers: ["children"] },
        { id: "t12p2q22", number: 22, prompt: "Bioprinting combines living cells with a supportive structural ______ material.", acceptableAnswers: ["scaffold"] },
        { id: "t12p2q23", number: 23, prompt: "Surgeons use printed anatomical ______ to rehearse complex procedures beforehand.", acceptableAnswers: ["models"] },
        { id: "t12p2q24", number: 24, prompt: "Researchers have already succeeded in printing simpler structures such as ______ grafts.", acceptableAnswers: ["skin"] },
        { id: "t12p2q25", number: 25, prompt: "______ approval processes for patient-specific devices can be lengthy and complex.", acceptableAnswers: ["regulatory"] },
        { id: "t12p2q26", number: 26, prompt: "3D printing originated in industrial ______ before expanding into medicine.", acceptableAnswers: ["prototyping"] },
      ],
    },
  ],
};

const TEST12_P3 = {
  id: "t12-p3",
  title: "The Sociology of Gentrification",
  topicArea: "Sociology",
  difficulty: "Harder",
  paragraphs: [
    { label: "A", text: "Gentrification, broadly defined as the process by which a previously lower-income urban neighbourhood experiences an influx of wealthier residents, businesses, and capital investment, resulting in rising property values, rents, and a gradually shifting demographic and cultural character, has become a widely discussed and often intensely contested topic within urban sociology, economics, and municipal policy debates across many major cities worldwide." },
    { label: "B", text: "Proponents of gentrification, or at least of certain specific aspects commonly associated with the broader phenomenon, point to genuine potential benefits, including increased municipal tax revenue that can, at least in principle, help fund improved public services, renovation and general improvement of previously deteriorating or neglected housing stock and public infrastructure, and reduced concentrated poverty within a given neighbourhood as household incomes gradually rise. Some economists further argue that increased, more diverse investment can meaningfully improve local economic opportunities, including new employment prospects for at least some existing long-term residents of the changing neighbourhood." },
    { label: "C", text: "Critics, however, emphasise the substantial and often severe social costs frequently borne disproportionately by existing lower-income residents. As property values and rents rise, long-term residents, particularly renters lacking legal long-term tenancy protections, frequently face mounting displacement pressure, forced to relocate to more affordable but often considerably less centrally located or well-served areas, disrupting long-established social networks, community support ties, and, in some documented cases, access to previously familiar employment opportunities and public services. Critics further argue that gentrification frequently erodes a neighbourhood's existing distinctive cultural character and established community identity as long-standing local businesses, often unable to afford steeply rising commercial rents, are gradually replaced by higher-end establishments explicitly catering to markedly different, generally wealthier incoming demographics." },
    { label: "D", text: "Researchers studying gentrification's complex causes have identified multiple significant contributing factors, including deliberate municipal policy decisions such as targeted zoning changes or public infrastructure investment, broader shifting generational preferences among younger, often more affluent professionals for urban rather than suburban living, and, in some well-documented cases, a phenomenon sometimes described as the \"rent gap,\" in which a substantial and growing disparity between a neighbourhood's current depressed property values and its genuine underlying potential value creates a powerful financial incentive for real estate investors to purchase and subsequently redevelop or substantially renovate existing properties." },
    { label: "E", text: "Policy responses aimed specifically at mitigating gentrification's more negative effects while attempting to preserve at least some of its genuinely positive aspects have included rent stabilisation and control measures, inclusionary zoning policies explicitly requiring new development projects to include a certain proportion of designated affordable housing units, and community land trusts, an alternative ownership model in which land is held collectively by a dedicated nonprofit organisation specifically to help preserve long-term housing affordability within a neighbourhood undergoing significant change. The genuine long-term effectiveness of these various policy approaches remains a matter of continued vigorous debate among urban policy researchers, with some critics arguing that such interventions, however well-intentioned, may at best only modestly slow the underlying displacement process rather than genuinely halting or reversing it." },
  ],
  questionGroups: [
    {
      type: "ynng",
      questions: [
        { id: "t12p3q27", number: 27, prompt: "The writer states that gentrification has no genuine benefits at all.", correctAnswer: "NO" },
        { id: "t12p3q28", number: 28, prompt: "Renters without long-term tenancy protections are especially vulnerable to displacement.", correctAnswer: "YES" },
        { id: "t12p3q29", number: 29, prompt: "All local businesses benefit financially from gentrification.", correctAnswer: "NOT GIVEN" },
        { id: "t12p3q30", number: 30, prompt: "The 'rent gap' concept relates to a disparity between current and potential property values.", correctAnswer: "YES" },
        { id: "t12p3q31", number: 31, prompt: "Community land trusts involve land being held collectively by a nonprofit organisation.", correctAnswer: "YES" },
        { id: "t12p3q32", number: 32, prompt: "All researchers agree that current policy responses fully halt displacement.", correctAnswer: "NO" },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t12p3q33", number: 33, prompt: "What kind of tax revenue can rise as a result of gentrification, according to proponents?", acceptableAnswers: ["municipal tax revenue", "tax revenue"] },
        { id: "t12p3q34", number: 34, prompt: "What term describes long-term residents being forced to relocate due to rising costs?", acceptableAnswers: ["displacement"] },
        { id: "t12p3q35", number: 35, prompt: "What phenomenon describes the disparity between current and potential property value?", acceptableAnswers: ["rent gap", "the rent gap"] },
        { id: "t12p3q36", number: 36, prompt: "What zoning policy requires new developments to include affordable units?", acceptableAnswers: ["inclusionary zoning"] },
      ],
    },
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "The gentrification debate",
      summaryTemplate: "Gentrification involves wealthier residents and investment moving into previously lower-income (37)______, raising property values and rents. Supporters point to benefits such as increased tax revenue and improved (38)______. Critics highlight the risk of (39)______, particularly among renters without long-term protections, along with the erosion of a neighbourhood's cultural character. Policy responses include rent control and community land (40)______, though their long-term effectiveness remains debated.",
      questions: [
        { id: "t12p3q37", number: 37, acceptableAnswers: ["neighbourhoods", "neighborhoods"] },
        { id: "t12p3q38", number: 38, acceptableAnswers: ["infrastructure", "housing"] },
        { id: "t12p3q39", number: 39, acceptableAnswers: ["displacement"] },
        { id: "t12p3q40", number: 40, acceptableAnswers: ["trusts"] },
      ],
    },
  ],
};

const READING_TEST_12 = { id: "rtest-12", number: 12, passages: [TEST12_P1, TEST12_P2, TEST12_P3] };

/* ============================================================
   DATA: READING TEST 13
   ============================================================ */
const TEST13_P1 = {
  id: "t13-p1",
  title: "The History of the Sandwich",
  topicArea: "History",
  difficulty: "Easier",
  paragraphs: [
    { label: "A", text: "The practice of eating food, particularly meat, placed between two pieces of bread almost certainly predates any formal naming of the practice by many centuries, with historians noting that bread has long served as a convenient, portable, edible container for other foods across numerous cultures throughout history, long before the term \"sandwich\" itself entered common English usage during the eighteenth century." },
    { label: "B", text: "The sandwich's popular English name is generally traced to John Montagu, the fourth Earl of Sandwich, an eighteenth-century British nobleman. According to the most commonly repeated popular account, Montagu, an enthusiastic card player, requested that his meat be served to him between slices of bread so that he could continue playing cards without pausing his game or dirtying his cards and hands with cutlery or greasy fingers, allowing him to eat conveniently one-handed while remaining fully engaged in play." },
    { label: "C", text: "Historians generally treat this popular anecdote with some reasonable scepticism, noting that near-contemporary accounts suggest Montagu may equally plausibly have requested this convenient meal while genuinely occupied with demanding naval or political administrative work rather than specifically at the card table, a detail the more romanticised, frequently repeated gambling version of the story tends to notably omit. Regardless of the story's precise historical accuracy in every specific detail, the earl's title became permanently and firmly attached to this convenient culinary format in the English language from that period onward." },
    { label: "D", text: "The sandwich subsequently spread in overall popularity throughout the nineteenth century, particularly as rapid industrialisation created large urban working populations genuinely requiring convenient, portable, relatively inexpensive food options that could be eaten quickly during genuinely limited factory work breaks, a practical need considerably different from the sandwich's originally more leisured, upper-class social context. Sliced bread, commercially introduced and popularised in the early twentieth century, further simplified and accelerated sandwich preparation considerably for ordinary home cooks." },
    { label: "E", text: "Today, the sandwich exists in an extraordinarily diverse and ever-expanding range of global variations, from the simple, classic British cheese sandwich to elaborate regional specialities such as the Vietnamese banh mi, the New Orleans po'boy, or the towering New York deli sandwich, each variation reflecting distinctive local ingredients, culinary traditions, and cultural preferences, even as the fundamentally simple underlying concept, portable food conveniently contained between bread, remains genuinely and recognisably consistent across these otherwise strikingly diverse culinary variations." },
  ],
  questionGroups: [
    {
      type: "tfng",
      questions: [
        { id: "t13p1q1", number: 1, prompt: "Eating food between bread predates the term \"sandwich\" by many centuries.", correctAnswer: "TRUE" },
        { id: "t13p1q2", number: 2, prompt: "The sandwich is named after John Montagu, the Earl of Sandwich.", correctAnswer: "TRUE" },
        { id: "t13p1q3", number: 3, prompt: "Historians are fully certain the card-playing story is completely accurate.", correctAnswer: "FALSE" },
        { id: "t13p1q4", number: 4, prompt: "Some accounts suggest Montagu wanted the meal for administrative work, not cards.", correctAnswer: "TRUE" },
        { id: "t13p1q5", number: 5, prompt: "The sandwich became popular partly due to industrialisation and factory work.", correctAnswer: "TRUE" },
        { id: "t13p1q6", number: 6, prompt: "Sliced bread was introduced before the sandwich became popular in the nineteenth century.", correctAnswer: "FALSE" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t13p1q7", number: 7, prompt: "The term \"sandwich\" entered common English usage during the", options: ["sixteenth century", "seventeenth century", "eighteenth century", "twentieth century"], correctAnswer: "eighteenth century" },
        { id: "t13p1q8", number: 8, prompt: "According to the popular account, Montagu wanted to eat without", options: ["leaving the table", "pausing his card game", "spending money", "sharing food"], correctAnswer: "pausing his card game" },
        { id: "t13p1q9", number: 9, prompt: "Historians treat the popular gambling anecdote with", options: ["complete certainty", "some scepticism", "total dismissal", "religious reverence"], correctAnswer: "some scepticism" },
        { id: "t13p1q10", number: 10, prompt: "Sliced bread was commercially introduced in the", options: ["eighteenth century", "nineteenth century", "early twentieth century", "late twentieth century"], correctAnswer: "early twentieth century" },
        { id: "t13p1q11", number: 11, prompt: "The banh mi is a sandwich variety associated with", options: ["France", "Vietnam", "New Orleans", "New York"], correctAnswer: "Vietnam" },
        { id: "t13p1q12", number: 12, prompt: "The po'boy is associated with", options: ["New York", "New Orleans", "Vietnam", "Britain"], correctAnswer: "New Orleans" },
        { id: "t13p1q13", number: 13, prompt: "According to the passage, what remains consistent across sandwich varieties?", options: ["the exact ingredients", "the basic concept of food between bread", "the price", "the preparation time"], correctAnswer: "the basic concept of food between bread" },
      ],
    },
  ],
};

const TEST13_P2 = {
  id: "t13-p2",
  title: "Autonomous Vehicles and Urban Planning",
  topicArea: "Technology",
  difficulty: "Moderate",
  paragraphs: [
    { label: "A", text: "The prospect of widespread autonomous vehicle adoption, cars and other vehicles capable of navigating roads and traffic without direct, continuous human control, has prompted urban planners to reconsider fundamental long-term assumptions underlying city design, many of which were originally established decades ago around the practical needs and behaviours of human-driven, privately owned vehicles rather than the potentially quite different usage patterns autonomous vehicles may eventually introduce." },
    { label: "B", text: "One frequently discussed potential consequence involves parking infrastructure. Since autonomous vehicles could, in principle, drop passengers directly at their destination before autonomously departing to park elsewhere, or potentially continue actively serving other passengers entirely rather than remaining parked and idle for extended periods, some urban planners anticipate a substantially reduced need for the extensive, centrally located parking infrastructure that currently occupies a very considerable proportion of valuable land in many city centres, potentially freeing significant urban space for alternative uses such as housing, parkland, or expanded pedestrian areas." },
    { label: "C", text: "Traffic flow and overall road capacity represent another significant area of active anticipated change. Proponents of autonomous vehicle technology argue that computer-controlled vehicles, capable of communicating directly with each other and reacting to changing road conditions considerably faster and more consistently than human drivers typically can, could potentially travel safely at closer following distances and coordinate much more efficiently at intersections, thereby meaningfully increasing effective road capacity without necessarily requiring costly physical road widening or other major additional infrastructure investment." },
    { label: "D", text: "However, some urban planning researchers caution against uncritically assuming that autonomous vehicles will straightforwardly reduce urban congestion. If autonomous vehicles are used predominantly for individual point-to-point trips rather than genuinely widely shared trips, and if their added convenience meaningfully encourages increased overall vehicle usage and total distance travelled, for example among individuals currently unable to drive themselves who would newly gain independent mobility, total urban vehicle traffic and associated congestion could conceivably increase rather than decrease, an outcome precisely opposite to the one many autonomous vehicle proponents commonly and confidently anticipate." },
    { label: "E", text: "Given this genuine uncertainty regarding autonomous vehicles' ultimate net effects, many forward-thinking urban planners now advocate for proactive, deliberate policy intervention rather than passively waiting to observe and merely react to autonomous vehicles' effects after their adoption has already substantially progressed. Suggested proactive measures include actively encouraging shared autonomous vehicle usage over purely individual private ownership models, strategically integrating autonomous vehicles thoughtfully alongside public transit systems rather than allowing them to simply compete directly against and undermine such transit, and carefully considering appropriate congestion pricing or similar policy mechanisms specifically designed to help ensure that any newly freed urban road capacity does not simply and predictably induce additional net vehicle demand." },
  ],
  questionGroups: [
    {
      type: "matching_heading",
      options: [
        "Encouraging proactive rather than reactive planning policy",
        "How self-driving cars might change parking needs",
        "A caution against assuming reduced congestion",
        "Potential improvements to traffic flow and road capacity",
        "How city planning assumptions may need to change",
        "The environmental impact of electric autonomous vehicles",
        "Public opinion surveys on autonomous vehicle safety",
      ],
      questions: [
        { id: "t13p2q14", number: 14, prompt: "Paragraph A", correctAnswer: "v" },
        { id: "t13p2q15", number: 15, prompt: "Paragraph B", correctAnswer: "ii" },
        { id: "t13p2q16", number: 16, prompt: "Paragraph C", correctAnswer: "iv" },
        { id: "t13p2q17", number: 17, prompt: "Paragraph D", correctAnswer: "iii" },
        { id: "t13p2q18", number: 18, prompt: "Paragraph E", correctAnswer: "i" },
      ],
    },
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t13p2q19", number: 19, prompt: "Autonomous vehicles could reduce the need for central ______ infrastructure.", acceptableAnswers: ["parking"] },
        { id: "t13p2q20", number: 20, prompt: "Freed urban space could be used for housing, parkland, or expanded ______ areas.", acceptableAnswers: ["pedestrian"] },
        { id: "t13p2q21", number: 21, prompt: "Autonomous vehicles may travel at closer ______ distances than human-driven cars.", acceptableAnswers: ["following"] },
        { id: "t13p2q22", number: 22, prompt: "Increased road capacity could occur without costly road ______.", acceptableAnswers: ["widening"] },
        { id: "t13p2q23", number: 23, prompt: "Some researchers warn that overall ______ could increase rather than decrease.", acceptableAnswers: ["congestion", "traffic"] },
        { id: "t13p2q24", number: 24, prompt: "Planners suggest encouraging ______ vehicle usage over private ownership.", acceptableAnswers: ["shared"] },
        { id: "t13p2q25", number: 25, prompt: "Autonomous vehicles should be integrated alongside, not compete with, public ______.", acceptableAnswers: ["transit"] },
        { id: "t13p2q26", number: 26, prompt: "______ pricing could help prevent freed road capacity from inducing more demand.", acceptableAnswers: ["congestion"] },
      ],
    },
  ],
};

const TEST13_P3 = {
  id: "t13-p3",
  title: "The Economics of Universal Healthcare Systems",
  topicArea: "Economics",
  difficulty: "Harder",
  paragraphs: [
    { label: "A", text: "Universal healthcare systems, in which a government ensures that all citizens have access to necessary medical care regardless of individual ability to pay, exist in a wide variety of distinct institutional forms across different countries, ranging from fully government-funded and directly government-operated single-payer systems to more mixed public-private models involving mandatory private insurance heavily regulated and substantially subsidised by government authorities." },
    { label: "B", text: "Proponents of universal healthcare frequently emphasise its potential for improved overall population health outcomes and, somewhat counterintuitively to critics unfamiliar with the underlying economic evidence, potentially lower total national healthcare spending compared to more fragmented systems. This apparent paradox is generally explained by universal systems' typically greater administrative efficiency, since a single or dominant payer can negotiate significantly more favourable prices with pharmaceutical companies and healthcare providers, alongside a stronger overall emphasis on preventive care, which can meaningfully reduce reliance on considerably more expensive emergency and acute treatment later, when otherwise preventable conditions have progressed to a more advanced and costly stage of illness." },
    { label: "C", text: "Critics of universal healthcare, conversely, frequently raise concerns regarding potentially longer waiting times for certain non-emergency medical procedures, since demand for genuinely free or heavily subsidised care can, without careful additional management, meaningfully exceed available medical system capacity in some circumstances. Critics also point to comparatively higher marginal tax rates typically required to adequately fund universal systems, and argue that reduced direct market competition between healthcare providers under some universal models could potentially reduce medical innovation incentives over time compared to more market-driven alternative healthcare systems." },
    { label: "D", text: "Economists studying comparative healthcare systems across different countries note that outcomes appear to depend considerably on specific implementation details rather than simply on the basic binary presence or absence of universal coverage in the abstract. Countries with universal systems demonstrate meaningfully varying performance on standard, comparable metrics such as wait times, patient-reported satisfaction, and measurable health outcomes, suggesting that thoughtful system design choices, including specific funding mechanisms, provider payment structures, and overall system capacity, matter considerably more for ultimate practical performance than the basic underlying universal versus non-universal coverage distinction alone." },
    { label: "E", text: "The economic case for or against universal healthcare consequently resists easy, simplistic summary, depending substantially on which specific comparator systems, evaluation metrics, and reasonable time horizons for analysis are chosen. What does appear considerably clearer from the available comparative evidence is that countries with some form of universal coverage generally achieve comparable or, in a meaningful number of documented cases, measurably better population health outcomes at broadly similar or, in certain well-documented cases, genuinely lower total healthcare expenditure as a share of overall national economic output than the United States, which notably lacks universal coverage while simultaneously maintaining by far the highest healthcare spending of any wealthy nation relative to the overall size of its economy." },
  ],
  questionGroups: [
    {
      type: "matching_ending",
      options: [
        "single-payer to mixed public-private models.",
        "greater administrative efficiency and preventive care emphasis.",
        "longer waiting times for non-emergency procedures.",
        "on specific implementation details rather than coverage alone.",
        "comparable or better outcomes at similar or lower cost.",
        "the complete elimination of private healthcare providers.",
        "reduced innovation incentives under some models.",
        "a fixed formula applicable to every country equally.",
      ],
      questions: [
        { id: "t13p3q27", number: 27, prompt: "Universal healthcare systems range from", correctAnswer: "single-payer to mixed public-private models." },
        { id: "t13p3q28", number: 28, prompt: "Lower total spending under universal systems is often explained by", correctAnswer: "greater administrative efficiency and preventive care emphasis." },
        { id: "t13p3q29", number: 29, prompt: "Critics of universal healthcare frequently point to", correctAnswer: "longer waiting times for non-emergency procedures." },
        { id: "t13p3q30", number: 30, prompt: "Some critics also argue universal models risk", correctAnswer: "reduced innovation incentives under some models." },
        { id: "t13p3q31", number: 31, prompt: "Comparative outcomes appear to depend considerably", correctAnswer: "on specific implementation details rather than coverage alone." },
        { id: "t13p3q32", number: 32, prompt: "Countries with universal coverage generally achieve", correctAnswer: "comparable or better outcomes at similar or lower cost." },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t13p3q33", number: 33, prompt: "What can a single or dominant payer negotiate more favourably with providers?", acceptableAnswers: ["prices"] },
        { id: "t13p3q34", number: 34, prompt: "What type of care can reduce reliance on expensive emergency treatment later?", acceptableAnswers: ["preventive care"] },
        { id: "t13p3q35", number: 35, prompt: "What do critics say is typically required to adequately fund universal systems?", acceptableAnswers: ["higher marginal tax rates", "higher tax rates"] },
        { id: "t13p3q36", number: 36, prompt: "Which country is described as lacking universal coverage despite high spending?", acceptableAnswers: ["the united states", "united states"] },
      ],
    },
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Weighing universal healthcare systems",
      summaryTemplate: "Universal healthcare systems vary considerably in (37)______, ranging from single-payer to mixed public-private models. Supporters argue these systems can improve health outcomes while reducing total (38)______ through administrative efficiency and preventive care. Critics point to longer waiting times and higher (39)______ needed to fund such systems. Economists suggest that outcomes depend more on implementation (40)______ than on universal coverage alone.",
      questions: [
        { id: "t13p3q37", number: 37, acceptableAnswers: ["form", "structure"] },
        { id: "t13p3q38", number: 38, acceptableAnswers: ["spending", "expenditure"] },
        { id: "t13p3q39", number: 39, acceptableAnswers: ["taxes", "tax"] },
        { id: "t13p3q40", number: 40, acceptableAnswers: ["details"] },
      ],
    },
  ],
};

const READING_TEST_13 = { id: "rtest-13", number: 13, passages: [TEST13_P1, TEST13_P2, TEST13_P3] };

/* ============================================================
   DATA: READING TEST 14
   ============================================================ */
const TEST14_P1 = {
  id: "t14-p1",
  title: "The Origins of Tea Culture",
  topicArea: "History",
  difficulty: "Easier",
  paragraphs: [
    { label: "A", text: "Tea drinking traces its origins to ancient China, where legend attributes its discovery to the mythical emperor Shen Nong around 2737 BCE, said to have accidentally discovered the beverage when tea leaves blew into a pot of water he was boiling for drinking. While this particular origin story is almost certainly more folklore than verified historical fact, archaeological and documentary evidence confirms that tea drinking was well established in China by at least the Han dynasty, several centuries before the common era." },
    { label: "B", text: "Tea's status gradually elevated from a primarily medicinal preparation, valued mainly for its perceived health benefits, to a genuinely refined cultural practice during the Tang dynasty, a period during which the scholar Lu Yu wrote the Cha Jing, or \"Classic of Tea,\" a comprehensive treatise systematically covering tea cultivation, preparation, and the increasingly formalised etiquette surrounding its consumption. This influential work is widely credited with substantially elevating tea drinking's cultural status considerably beyond a simple beverage toward something approaching a genuine art form worthy of serious scholarly attention." },
    { label: "C", text: "Tea reached Japan via Buddhist monks travelling between China and Japan around the ninth century, where it was gradually and distinctively developed into the elaborate Japanese tea ceremony, known as chanoyu, a highly ritualised practice emphasising mindfulness, aesthetic simplicity, and respectful hospitality that extends considerably beyond the mere physical act of drinking tea to become a carefully choreographed, holistic spiritual and social practice." },
    { label: "D", text: "Tea's introduction to Europe occurred considerably later, arriving via Portuguese and Dutch traders during the sixteenth and seventeenth centuries, initially as an expensive luxury good accessible only to the wealthy. Tea's popularity in Britain grew particularly dramatically during the eighteenth century, eventually becoming so culturally and economically central to British national identity that the British East India Company's tea trade became deeply entangled with major geopolitical events, including, notably, tensions that eventually contributed to the American Revolution, sparked partly by colonial anger over British tea taxation policies." },
    { label: "E", text: "British colonial interests subsequently established large-scale tea plantations in India and Ceylon (present-day Sri Lanka) during the nineteenth century, partly motivated by a specific desire to reduce economic dependence on Chinese tea imports following escalating diplomatic and trade tensions between Britain and China. These new colonial plantations ultimately transformed global tea production and trade patterns so substantially and permanently that India subsequently became, and for a considerable period remained, one of the world's largest tea producers, a position it continues to hold, alongside China, among leading global producers today." },
  ],
  questionGroups: [
    {
      type: "tfng",
      questions: [
        { id: "t14p1q1", number: 1, prompt: "Tea drinking is traced to ancient China.", correctAnswer: "TRUE" },
        { id: "t14p1q2", number: 2, prompt: "The Shen Nong origin story is confirmed as historically accurate fact.", correctAnswer: "FALSE" },
        { id: "t14p1q3", number: 3, prompt: "Lu Yu wrote a comprehensive treatise on tea called the Cha Jing.", correctAnswer: "TRUE" },
        { id: "t14p1q4", number: 4, prompt: "The Japanese tea ceremony developed independently of Chinese influence.", correctAnswer: "FALSE" },
        { id: "t14p1q5", number: 5, prompt: "Tea arrived in Europe before it reached Japan.", correctAnswer: "FALSE" },
        { id: "t14p1q6", number: 6, prompt: "Colonial tea plantations were established in India and Ceylon during the nineteenth century.", correctAnswer: "TRUE" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t14p1q7", number: 7, prompt: "Tea's mythical discovery is attributed to", options: ["Lu Yu", "Shen Nong", "a Buddhist monk", "a Portuguese trader"], correctAnswer: "Shen Nong" },
        { id: "t14p1q8", number: 8, prompt: "Tea's cultural status was elevated significantly during the", options: ["Han dynasty", "Tang dynasty", "Ming dynasty", "Qing dynasty"], correctAnswer: "Tang dynasty" },
        { id: "t14p1q9", number: 9, prompt: "The Japanese tea ceremony is known as", options: ["Cha Jing", "chanoyu", "shatranj", "shogun"], correctAnswer: "chanoyu" },
        { id: "t14p1q10", number: 10, prompt: "Tea reached Europe via", options: ["Chinese traders directly", "Portuguese and Dutch traders", "British colonisers first", "Indian merchants"], correctAnswer: "Portuguese and Dutch traders" },
        { id: "t14p1q11", number: 11, prompt: "British tea taxation contributed to tensions leading to", options: ["World War I", "the American Revolution", "the Opium Wars", "the Napoleonic Wars"], correctAnswer: "the American Revolution" },
        { id: "t14p1q12", number: 12, prompt: "Colonial tea plantations in India were partly established to reduce dependence on", options: ["Japanese tea", "Chinese tea imports", "Portuguese trade", "Dutch shipping"], correctAnswer: "Chinese tea imports" },
        { id: "t14p1q13", number: 13, prompt: "Today, leading global tea producers include", options: ["only Britain", "India and China", "only Japan", "only Sri Lanka"], correctAnswer: "India and China" },
      ],
    },
  ],
};

const TEST14_P2 = {
  id: "t14-p2",
  title: "Soil Degradation and Sustainable Agriculture",
  topicArea: "Environment",
  difficulty: "Moderate",
  paragraphs: [
    { label: "A", text: "Soil, often overlooked as a simple, static growing medium, is in fact a complex, living system supporting vast communities of microorganisms essential to nutrient cycling and plant health, and its degradation through erosion, nutrient depletion, and structural compaction represents one of the most significant, if comparatively underappreciated, environmental and food security challenges currently confronting global agriculture." },
    { label: "B", text: "Modern intensive farming practices, while enabling historically unprecedented crop yields sufficient to feed a substantially larger global population than earlier agricultural methods could support, have simultaneously contributed significantly to accelerating soil degradation in many agricultural regions worldwide. Heavy machinery use compacts soil structure, repeated tilling disrupts and can permanently damage the delicate underlying soil ecosystem, and reliance on synthetic fertilisers, while boosting short-term crop yields considerably, can gradually diminish soil's natural fertility and structural health over an extended period if not carefully and thoughtfully managed alongside genuinely sustainable practices." },
    { label: "C", text: "Soil erosion, the gradual physical loss of fertile topsoil through wind or water action, occurs at rates in many intensively farmed agricultural regions considerably faster than natural soil formation processes can adequately replace, a genuinely troubling and largely irreversible imbalance given that meaningful soil formation through natural weathering and organic decomposition processes typically requires many centuries to produce even a comparatively modest additional depth of new, fertile topsoil under most natural conditions." },
    { label: "D", text: "In response to these mounting and increasingly well-documented concerns, various sustainable agricultural practices have gained considerable renewed attention and growing adoption among researchers, farmers, and policymakers alike. Cover cropping, planting non-commercial crops specifically to protect and enrich the soil between primary commercial growing seasons rather than leaving fields bare, can meaningfully reduce erosion while simultaneously adding valuable organic matter back into the soil system. No-till or reduced-tillage farming methods minimise soil disturbance from heavy machinery, while crop rotation strategies help prevent the specific nutrient depletion patterns that repeatedly growing the exact same crop in the same field year after year tends to reliably cause over time." },
    { label: "E", text: "Despite growing recognition of soil degradation's genuine long-term severity and demonstrated adoption of various promising sustainable alternative practices in some regions, transitioning away from established conventional intensive farming methods presents real, practical, and often underappreciated economic challenges for many individual farmers, particularly since sustainable practices can sometimes require higher upfront costs or a temporary, transitional reduction in crop yields before genuine long-term soil health benefits are ultimately realised, creating potentially difficult short-term financial pressures that can meaningfully discourage adoption even among farmers who are otherwise entirely convinced of sustainable methods' genuine long-term value and importance." },
  ],
  questionGroups: [
    {
      type: "matching_heading",
      options: [
        "Practical barriers to adopting sustainable farming methods",
        "Techniques farmers use to protect and restore soil",
        "Why soil is more complex than commonly assumed",
        "How intensive farming has contributed to soil decline",
        "The imbalance between erosion and natural soil formation",
        "Government subsidies for organic farming certification",
        "The chemical composition of fertile topsoil",
      ],
      questions: [
        { id: "t14p2q14", number: 14, prompt: "Paragraph A", correctAnswer: "iii" },
        { id: "t14p2q15", number: 15, prompt: "Paragraph B", correctAnswer: "iv" },
        { id: "t14p2q16", number: 16, prompt: "Paragraph C", correctAnswer: "v" },
        { id: "t14p2q17", number: 17, prompt: "Paragraph D", correctAnswer: "ii" },
        { id: "t14p2q18", number: 18, prompt: "Paragraph E", correctAnswer: "i" },
      ],
    },
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t14p2q19", number: 19, prompt: "Soil supports vast communities of ______ essential to nutrient cycling.", acceptableAnswers: ["microorganisms"] },
        { id: "t14p2q20", number: 20, prompt: "Heavy machinery use causes soil ______, damaging its structure.", acceptableAnswers: ["compaction", "compacts"] },
        { id: "t14p2q21", number: 21, prompt: "Soil erosion is the gradual loss of fertile ______ through wind or water.", acceptableAnswers: ["topsoil"] },
        { id: "t14p2q22", number: 22, prompt: "Natural soil formation typically requires many ______ to produce modest new topsoil.", acceptableAnswers: ["centuries"] },
        { id: "t14p2q23", number: 23, prompt: "______ cropping protects and enriches soil between commercial growing seasons.", acceptableAnswers: ["cover"] },
        { id: "t14p2q24", number: 24, prompt: "______ farming methods minimise soil disturbance from heavy machinery.", acceptableAnswers: ["no-till", "reduced-tillage"] },
        { id: "t14p2q25", number: 25, prompt: "Crop ______ helps prevent nutrient depletion from repeated planting of the same crop.", acceptableAnswers: ["rotation"] },
        { id: "t14p2q26", number: 26, prompt: "Sustainable practices can require higher ______ costs before benefits are realised.", acceptableAnswers: ["upfront"] },
      ],
    },
  ],
};

const TEST14_P3 = {
  id: "t14-p3",
  title: "The Philosophy and Science of Consciousness",
  topicArea: "Philosophy",
  difficulty: "Harder",
  paragraphs: [
    { label: "A", text: "Consciousness, the subjective quality of experience, the sense that there is something it is genuinely like to see the colour red or feel physical pain, remains among the most persistently challenging problems confronting both philosophy and cognitive science, resisting straightforward explanation in a manner that has led philosopher David Chalmers to influentially distinguish between what he termed the \"easy problems\" of consciousness and the considerably more intractable \"hard problem.\"" },
    { label: "B", text: "The so-called easy problems, though genuinely difficult in their own right and far from trivial to fully solve, involve explaining the specific cognitive functions and observable behaviours associated with consciousness, such as how the brain integrates diverse sensory information, focuses and directs attention, or reports on and describes its own internal mental states to others. These particular questions are generally considered at least conceptually tractable through standard, well-established neuroscientific and cognitive methods, even if the actual underlying neural mechanisms involved remain, in many specific cases, still only partially understood by current science." },
    { label: "C", text: "The hard problem, by contrast, concerns why and how physical processes occurring within the brain give rise to subjective experience at all, why there is genuinely something it feels like from the inside to be a conscious, experiencing being rather than, in principle, all the same complex neural information processing occurring without any accompanying subjective experience whatsoever, a coherent theoretical possibility sometimes vividly described in philosophical discussions as a hypothetical \"philosophical zombie.\" Critics of this particular framing argue that the hard problem may ultimately rest on a subtle but significant conceptual confusion, while its committed defenders maintain that it identifies a genuinely fundamental explanatory gap that current physicalist scientific approaches have not yet adequately closed or resolved." },
    { label: "D", text: "Various theoretical frameworks have been proposed in the ongoing attempt to address consciousness, including integrated information theory, which proposes that consciousness corresponds directly to a system's capacity to integrate diverse information in specific, mathematically definable ways, and global workspace theory, which suggests that consciousness meaningfully emerges when information is made sufficiently widely and simultaneously available across multiple distinct specialised brain regions and networks, functioning somewhat analogously to a shared, centrally accessible cognitive workspace. Neither of these prominent theoretical frameworks, nor indeed any other currently proposed theory, has yet achieved genuinely broad, settled scientific consensus regarding consciousness's fundamental nature." },
    { label: "E", text: "The practical stakes of eventually resolving these deep and persistent theoretical questions extend well beyond abstract philosophical or purely academic interest. As artificial intelligence systems grow increasingly sophisticated in their observable behaviour and capabilities, questions regarding whether such systems might, now or in some future form, possess any degree of genuine subjective experience carry significant and directly relevant ethical implications, while, in clinical medical contexts, accurately and reliably assessing the presence, absence, or precise degree of consciousness in patients with severe brain injuries or various profoundly altered states of awareness remains a genuinely difficult and ethically fraught practical challenge with direct, serious, real-world consequences for patient treatment and end-of-life care decisions." },
  ],
  questionGroups: [
    {
      type: "ynng",
      questions: [
        { id: "t14p3q27", number: 27, prompt: "Chalmers distinguished between easy problems and a hard problem of consciousness.", correctAnswer: "YES" },
        { id: "t14p3q28", number: 28, prompt: "The easy problems of consciousness are considered simple to solve.", correctAnswer: "NO" },
        { id: "t14p3q29", number: 29, prompt: "All philosophers agree the hard problem identifies a genuine explanatory gap.", correctAnswer: "NOT GIVEN" },
        { id: "t14p3q30", number: 30, prompt: "Integrated information theory has achieved broad, settled scientific consensus.", correctAnswer: "NO" },
        { id: "t14p3q31", number: 31, prompt: "Questions about AI consciousness carry ethical implications.", correctAnswer: "YES" },
        { id: "t14p3q32", number: 32, prompt: "Assessing consciousness in brain-injured patients has no real-world consequences.", correctAnswer: "NO" },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t14p3q33", number: 33, prompt: "Who influentially distinguished between the easy and hard problems of consciousness?", acceptableAnswers: ["david chalmers", "chalmers"] },
        { id: "t14p3q34", number: 34, prompt: "What hypothetical being is used to illustrate the idea of processing without experience?", acceptableAnswers: ["philosophical zombie"] },
        { id: "t14p3q35", number: 35, prompt: "What theory proposes consciousness corresponds to a system's capacity to integrate information?", acceptableAnswers: ["integrated information theory"] },
        { id: "t14p3q36", number: 36, prompt: "What theory suggests consciousness emerges when information is widely shared across brain regions?", acceptableAnswers: ["global workspace theory"] },
      ],
    },
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "The puzzle of subjective experience",
      summaryTemplate: "Philosopher David Chalmers distinguished between the easy problems of consciousness, which concern observable brain (37)______, and the hard problem, which concerns why physical processes give rise to subjective (38)______ at all. Several theories have been proposed, including integrated information theory and global (39)______ theory, but none has achieved broad scientific consensus. These questions have practical relevance for assessing consciousness in AI systems and in patients with severe brain (40)______.",
      questions: [
        { id: "t14p3q37", number: 37, acceptableAnswers: ["functions", "behaviours"] },
        { id: "t14p3q38", number: 38, acceptableAnswers: ["experience"] },
        { id: "t14p3q39", number: 39, acceptableAnswers: ["workspace"] },
        { id: "t14p3q40", number: 40, acceptableAnswers: ["injuries"] },
      ],
    },
  ],
};

const READING_TEST_14 = { id: "rtest-14", number: 14, passages: [TEST14_P1, TEST14_P2, TEST14_P3] };

/* ============================================================
   DATA: READING TEST 15
   ============================================================ */
const TEST15_P1 = {
  id: "t15-p1",
  title: "The Invention of Photography",
  topicArea: "History",
  difficulty: "Easier",
  paragraphs: [
    { label: "A", text: "The desire to permanently capture visual images predates photography's actual technical invention by centuries, with the camera obscura, a simple optical device that projects an inverted image of an external scene onto an interior surface through a small aperture, known and used by artists as a drawing aid since at least the Renaissance period, providing a genuinely accurate optical projection but, crucially, no means whatsoever of permanently fixing or preserving that projected image." },
    { label: "B", text: "French inventor Joseph Nicéphore Niépce is generally credited with producing the earliest surviving permanent photograph, created around 1826 or 1827 using a process he termed heliography, which required an exceptionally long exposure time of at least eight hours, and quite possibly considerably longer, to adequately capture a simple, faint image of the view from his estate's window, using light-sensitive chemically treated bitumen coated onto a pewter plate as the recording medium." },
    { label: "C", text: "Niépce's collaborator and eventual business partner Louis Daguerre subsequently developed and refined a significantly more practical process, publicly announced in 1839 and named the daguerreotype after its inventor, which dramatically reduced necessary exposure times to a matter of minutes rather than hours and produced considerably sharper, more detailed images. The French government, recognising the daguerreotype's evident and considerable significance, purchased the rights to the process and made the detailed technical process freely available to the public, a decision that facilitated its remarkably rapid subsequent spread and adoption throughout Europe and beyond." },
    { label: "D", text: "Photography's technical capabilities and accessibility continued to improve rapidly throughout the remainder of the nineteenth century. George Eastman's introduction of relatively inexpensive roll film and the accompanying simple, easy-to-use Kodak camera in 1888 dramatically democratised photography, transforming it definitively from a specialised, technically demanding practice largely restricted to trained professionals and dedicated serious amateurs into an activity genuinely and easily accessible to ordinary members of the general public, memorably captured by Eastman's famous marketing slogan: \"You press the button, we do the rest.\"" },
    { label: "E", text: "The subsequent twentieth-century transition from chemical film-based photography to digital imaging technology, beginning with early, primitive digital sensors developed during the 1970s and reaching genuine widespread mainstream consumer adoption by the early 2000s, represented arguably as significant and transformative a technological shift as photography's original nineteenth-century invention, fundamentally altering not only the underlying technical process itself but also broader patterns of image consumption, sharing, and everyday social use, particularly following the subsequent, closely related rise of internet-connected smartphones equipped with increasingly capable built-in cameras." },
  ],
  questionGroups: [
    {
      type: "tfng",
      questions: [
        { id: "t15p1q1", number: 1, prompt: "The camera obscura could permanently fix or preserve images.", correctAnswer: "FALSE" },
        { id: "t15p1q2", number: 2, prompt: "Niépce's earliest surviving photograph required an exposure of at least eight hours.", correctAnswer: "TRUE" },
        { id: "t15p1q3", number: 3, prompt: "Daguerre's process required longer exposure times than Niépce's original process.", correctAnswer: "FALSE" },
        { id: "t15p1q4", number: 4, prompt: "The French government kept the daguerreotype process secret and restricted.", correctAnswer: "FALSE" },
        { id: "t15p1q5", number: 5, prompt: "George Eastman's Kodak camera was introduced in 1888.", correctAnswer: "TRUE" },
        { id: "t15p1q6", number: 6, prompt: "Digital photography reached widespread mainstream adoption before the 1990s.", correctAnswer: "FALSE" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t15p1q7", number: 7, prompt: "The camera obscura was traditionally used by artists as", options: ["a light source", "a drawing aid", "a printing device", "a storage device"], correctAnswer: "a drawing aid" },
        { id: "t15p1q8", number: 8, prompt: "Niépce's process was called", options: ["daguerreotype", "heliography", "Kodachrome", "roll film"], correctAnswer: "heliography" },
        { id: "t15p1q9", number: 9, prompt: "Niépce's photograph was recorded on", options: ["paper", "glass", "pewter plate coated with bitumen", "canvas"], correctAnswer: "pewter plate coated with bitumen" },
        { id: "t15p1q10", number: 10, prompt: "The daguerreotype was publicly announced in", options: ["1826", "1839", "1888", "1900"], correctAnswer: "1839" },
        { id: "t15p1q11", number: 11, prompt: "Eastman's Kodak camera used", options: ["glass plates", "roll film", "digital sensors", "heliography"], correctAnswer: "roll film" },
        { id: "t15p1q12", number: 12, prompt: "Eastman's slogan was \"You press the button,", options: ["we do the rest\"", "we develop it\"", "it's automatic\"", "and smile\""], correctAnswer: "we do the rest\"" },
        { id: "t15p1q13", number: 13, prompt: "Early digital sensors were developed during the", options: ["1930s", "1950s", "1970s", "1990s"], correctAnswer: "1970s" },
      ],
    },
  ],
};

const TEST15_P2 = {
  id: "t15-p2",
  title: "Urban Heat Islands",
  topicArea: "Environment",
  difficulty: "Moderate",
  paragraphs: [
    { label: "A", text: "Urban heat islands refer to the well-documented phenomenon in which cities experience measurably higher air temperatures than surrounding rural areas, particularly during evening and nighttime hours, a temperature difference that can, in some larger, densely built cities, reach several degrees Celsius during periods of otherwise calm, clear weather conditions most conducive to observing the effect clearly." },
    { label: "B", text: "This localised warming effect stems primarily from the physical properties of common urban building materials. Asphalt and concrete, extensively used in road surfaces and buildings throughout most cities, absorb and store substantially more solar radiation during daylight hours than natural vegetation or soil typically would, then gradually release this stored heat back into the surrounding air after sunset, a process considerably slower than the more rapid nighttime cooling that vegetated or otherwise undeveloped rural land generally experiences under comparable conditions." },
    { label: "C", text: "Beyond building materials alone, several additional interconnected factors contribute meaningfully to the urban heat island effect. Reduced vegetation cover in cities removes a significant natural cooling mechanism, since plants cool surrounding air through evapotranspiration, and dense urban building configurations can trap warm air at street level while simultaneously blocking cooling wind flow. Waste heat generated by vehicles, industrial processes, and building air conditioning systems adds a further additional direct contribution to already elevated ambient urban temperatures." },
    { label: "D", text: "The urban heat island effect carries genuine, tangible public health and economic consequences that extend well beyond simple comfort considerations. Elevated urban temperatures can meaningfully increase heat-related illness and mortality risk, particularly during already dangerous extreme heat events, disproportionately affecting vulnerable populations such as elderly residents or individuals lacking reliable access to home air conditioning. Increased cooling energy demand associated with the effect also raises both household electricity costs and overall associated greenhouse gas emissions in a genuinely self-reinforcing cycle of concern to urban planners and public health officials alike." },
    { label: "E", text: "Various mitigation strategies are increasingly being actively trialled and implemented by cities seeking to meaningfully address the urban heat island effect, including reflective \"cool roof\" coatings specifically designed to reduce solar heat absorption, expanded urban tree planting and green roof installation programmes to help restore lost natural cooling capacity, and increased use of more permeable, lighter-coloured paving materials that absorb and subsequently retain considerably less heat than conventional dark asphalt surfaces. Early, cautiously encouraging results from several pilot programmes in various cities suggest these varied combined approaches can, when properly implemented together as part of a coordinated strategy, achieve genuinely meaningful measurable local temperature reductions." },
  ],
  questionGroups: [
    {
      type: "matching_heading",
      options: [
        "Health and economic consequences of urban heat",
        "Strategies cities are trialling to reduce urban heat",
        "A general description of the urban heat island effect",
        "Why building materials contribute to urban warming",
        "Additional factors that worsen the urban heat effect",
        "Comparing urban heat islands across different continents",
        "The history of asphalt as a road-building material",
      ],
      questions: [
        { id: "t15p2q14", number: 14, prompt: "Paragraph A", correctAnswer: "iii" },
        { id: "t15p2q15", number: 15, prompt: "Paragraph B", correctAnswer: "iv" },
        { id: "t15p2q16", number: 16, prompt: "Paragraph C", correctAnswer: "v" },
        { id: "t15p2q17", number: 17, prompt: "Paragraph D", correctAnswer: "i" },
        { id: "t15p2q18", number: 18, prompt: "Paragraph E", correctAnswer: "ii" },
      ],
    },
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t15p2q19", number: 19, prompt: "Urban heat islands are especially noticeable during ______ hours.", acceptableAnswers: ["evening and nighttime", "nighttime"] },
        { id: "t15p2q20", number: 20, prompt: "Asphalt and concrete absorb more ______ than natural vegetation or soil.", acceptableAnswers: ["solar radiation"] },
        { id: "t15p2q21", number: 21, prompt: "Plants cool surrounding air through a process called ______.", acceptableAnswers: ["evapotranspiration"] },
        { id: "t15p2q22", number: 22, prompt: "Vehicles and air conditioning systems add ______ heat to urban areas.", acceptableAnswers: ["waste"] },
        { id: "t15p2q23", number: 23, prompt: "Elevated temperatures disproportionately affect ______ residents and those without air conditioning.", acceptableAnswers: ["elderly"] },
        { id: "t15p2q24", number: 24, prompt: "\"Cool roof\" coatings are designed to reduce solar heat ______.", acceptableAnswers: ["absorption"] },
        { id: "t15p2q25", number: 25, prompt: "Expanded ______ planting can help restore lost natural cooling capacity.", acceptableAnswers: ["tree"] },
        { id: "t15p2q26", number: 26, prompt: "Pilot programmes suggest combined strategies can achieve meaningful temperature ______.", acceptableAnswers: ["reductions"] },
      ],
    },
  ],
};

const TEST15_P3 = {
  id: "t15-p3",
  title: "The Psychology of Group Decision-Making",
  topicArea: "Psychology",
  difficulty: "Harder",
  paragraphs: [
    { label: "A", text: "Groups are often assumed, both intuitively and in much conventional organisational wisdom, to make better decisions than individuals acting alone, benefiting in principle from a genuinely wider pool of available information, diverse perspectives, and mutual critical scrutiny of proposed ideas. Psychological research, however, has identified numerous well-documented circumstances under which group decision-making processes can, somewhat counterintuitively, produce demonstrably worse outcomes than even a reasonably competent individual might independently achieve alone." },
    { label: "B", text: "Social psychologist Irving Janis's influential concept of \"groupthink,\" developed in the 1970s primarily through detailed retrospective analysis of several significant historical foreign policy fiascos, describes a specific pattern in which strong group cohesion and a powerful, often unconscious desire for internal consensus and harmony can override individual members' genuinely realistic, independent appraisal of alternative courses of action. Symptoms of groupthink identified by Janis include a shared, unwarranted illusion of invulnerability, strong collective rationalisation of the chosen course of action despite emerging warning signs, and, perhaps most critically and consequentially, direct or indirect pressure applied against any individual group member who dares to openly express meaningful doubt or dissent from the emerging group consensus." },
    { label: "C", text: "A closely related phenomenon, group polarisation, describes the well-documented empirical tendency for group discussion to shift the group's collective position toward a more extreme version of individual members' initial average pre-discussion inclination, rather than settling, as might naively be expected, on a genuinely moderate, averaged compromise position. If most individual group members privately lean somewhat cautious on a given issue before discussion begins, group discussion frequently makes the group's final collective decision even more cautious than the average individual member's original position; conversely, if members lean somewhat risk-tolerant beforehand, group discussion frequently makes the final collective decision even more risk-tolerant still." },
    { label: "D", text: "Researchers have identified several practical countermeasures that can help meaningfully mitigate these well-documented group decision-making pitfalls. Deliberately assigning a designated \"devil's advocate\" role, tasked specifically with actively arguing against the emerging group consensus regardless of their own personal actual views, can help meaningfully surface previously overlooked or suppressed concerns. Actively encouraging genuinely anonymous input, for example through structured techniques such as the Delphi method, can help reduce direct social pressure toward premature, artificial consensus, while deliberately and explicitly seeking out genuinely diverse perspectives and actively welcoming, rather than merely tolerating, constructive dissent can help meaningfully counteract group polarisation's tendency to push toward more extreme collective positions." },
    { label: "E", text: "Despite genuine, growing awareness of these well-documented psychological pitfalls across many organisations, groupthink and group polarisation continue to meaningfully influence decision-making within many organisations and institutions, partly because the specific conditions that reliably foster these particular dynamics, notably strong group cohesion, insulation from genuinely outside or dissenting perspectives, and directive leadership styles that implicitly or explicitly discourage open dissent, are frequently also the very same conditions many organisations otherwise actively and deliberately cultivate for entirely different, often legitimate organisational reasons, such as fostering strong team unity, maintaining efficient decision-making speed, or ensuring effective, decisive organisational leadership." },
  ],
  questionGroups: [
    {
      type: "matching_ending",
      options: [
        "wider information and diverse perspectives.",
        "override realistic individual appraisal of options.",
        "a more extreme version of initial inclinations.",
        "assigning a designated devil's advocate.",
        "conditions organisations often cultivate for other reasons.",
        "always producing better decisions than individuals.",
        "developed through analysis of foreign policy fiascos.",
        "reducing direct social pressure toward consensus.",
      ],
      questions: [
        { id: "t15p3q27", number: 27, prompt: "Groups are often assumed to benefit from", correctAnswer: "wider information and diverse perspectives." },
        { id: "t15p3q28", number: 28, prompt: "Janis's concept of groupthink was", correctAnswer: "developed through analysis of foreign policy fiascos." },
        { id: "t15p3q29", number: 29, prompt: "Groupthink can cause group cohesion to", correctAnswer: "override realistic individual appraisal of options." },
        { id: "t15p3q30", number: 30, prompt: "Group polarisation shifts collective decisions toward", correctAnswer: "a more extreme version of initial inclinations." },
        { id: "t15p3q31", number: 31, prompt: "One countermeasure to groupthink involves", correctAnswer: "assigning a designated devil's advocate." },
        { id: "t15p3q32", number: 32, prompt: "Groupthink persists in organisations partly because it results from", correctAnswer: "conditions organisations often cultivate for other reasons." },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t15p3q33", number: 33, prompt: "Who developed the concept of groupthink?", acceptableAnswers: ["irving janis", "janis"] },
        { id: "t15p3q34", number: 34, prompt: "What term describes the tendency for group discussion to produce more extreme positions?", acceptableAnswers: ["group polarisation"] },
        { id: "t15p3q35", number: 35, prompt: "What structured technique can help reduce social pressure toward premature consensus?", acceptableAnswers: ["the delphi method", "delphi method"] },
        { id: "t15p3q36", number: 36, prompt: "What role can be assigned to help surface overlooked concerns in a group?", acceptableAnswers: ["devil's advocate", "a devil's advocate"] },
      ],
    },
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "When groups decide badly",
      summaryTemplate: "Groups are often assumed to make better decisions than individuals, but research shows this is not always true. Irving Janis's concept of (37)______ describes how group cohesion can override realistic individual judgment. A related phenomenon, group (38)______, describes how discussion tends to push collective decisions toward more extreme positions. Countermeasures include assigning a devil's (39)______ and encouraging anonymous input. These dynamics persist partly because the conditions that cause them are often deliberately (40)______ by organisations for other reasons.",
      questions: [
        { id: "t15p3q37", number: 37, acceptableAnswers: ["groupthink"] },
        { id: "t15p3q38", number: 38, acceptableAnswers: ["polarisation", "polarization"] },
        { id: "t15p3q39", number: 39, acceptableAnswers: ["advocate"] },
        { id: "t15p3q40", number: 40, acceptableAnswers: ["cultivated"] },
      ],
    },
  ],
};

const READING_TEST_15 = { id: "rtest-15", number: 15, passages: [TEST15_P1, TEST15_P2, TEST15_P3] };

/* ============================================================
   DATA: READING TEST 16
   ============================================================ */
const TEST16_P1 = {
  id: "t16-p1",
  title: "The Invention of Braille",
  topicArea: "History",
  difficulty: "Easier",
  paragraphs: [
    { label: "A", text: "Before the development of a genuinely practical tactile reading and writing system, blind and severely visually impaired individuals had access only to a limited range of unsatisfactory alternatives, including embossed Roman-letter systems that raised standard printed letters slightly off the page. These earlier tactile systems, though a genuine improvement over no tactile system at all, proved slow and difficult to read by touch, since standard printed letterforms had originally been designed and optimised for visual recognition rather than for genuinely efficient tactile identification by fingertip." },
    { label: "B", text: "Louis Braille, blinded in a childhood accident at the age of three, encountered a different and considerably more promising tactile approach as a young student at the Royal Institute for Blind Youth in Paris: a military night-writing code developed by French army captain Charles Barbier, originally intended to allow soldiers to silently read tactile messages in complete darkness without needing to strike a light that might reveal their position to nearby enemy forces." },
    { label: "C", text: "Barbier's original military system used a cell of twelve raised dots to represent various sounds, but young Braille recognised that this particular configuration was, in practice, too large and complex to be reliably distinguished under a single fingertip in one continuous touch. Beginning around 1824, when he was still only fifteen years old, Braille began systematically developing and refining a simplified alternative system using a considerably more compact six-dot cell, capable of representing the full alphabet, punctuation, and numerals through sixty-three possible distinct dot combinations." },
    { label: "D", text: "Despite braille's now-evident and considerable practical superiority over all earlier competing tactile systems, its adoption proceeded remarkably slowly and faced considerable institutional resistance during Braille's own relatively short lifetime; the very same institute where he had studied and later worked as a teacher did not officially adopt his system for its own regular instruction until 1854, two years after his premature death from tuberculosis at just forty-three years of age, having never lived to see his system's eventual widespread adoption and recognition." },
    { label: "E", text: "Braille subsequently spread internationally throughout the following decades, eventually becoming adapted for use across a great many of the world's languages, though achieving genuine international standardisation, particularly for mathematical and scientific notation, required considerably further additional decades of dedicated collaborative effort. Today, despite the continued rise of audio technology and text-to-speech software as widely available alternative accessibility options, braille literacy remains a critically important tool for genuine literacy, independence, and full educational access among blind and severely visually impaired individuals worldwide." },
  ],
  questionGroups: [
    {
      type: "tfng",
      questions: [
        { id: "t16p1q1", number: 1, prompt: "Embossed Roman-letter systems were easy and fast to read by touch.", correctAnswer: "FALSE" },
        { id: "t16p1q2", number: 2, prompt: "Louis Braille was blinded in a childhood accident.", correctAnswer: "TRUE" },
        { id: "t16p1q3", number: 3, prompt: "Charles Barbier's system was originally designed for military use.", correctAnswer: "TRUE" },
        { id: "t16p1q4", number: 4, prompt: "Barbier's original system used a six-dot cell.", correctAnswer: "FALSE" },
        { id: "t16p1q5", number: 5, prompt: "Braille's own institute quickly adopted his system during his lifetime.", correctAnswer: "FALSE" },
        { id: "t16p1q6", number: 6, prompt: "Braille literacy remains important despite the rise of audio technology.", correctAnswer: "TRUE" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t16p1q7", number: 7, prompt: "Louis Braille studied at", options: ["a military academy", "the Royal Institute for Blind Youth", "a Paris university", "a monastery school"], correctAnswer: "the Royal Institute for Blind Youth" },
        { id: "t16p1q8", number: 8, prompt: "Barbier's military system was intended to allow soldiers to read", options: ["in bright daylight", "silently in complete darkness", "underwater", "at high speed"], correctAnswer: "silently in complete darkness" },
        { id: "t16p1q9", number: 9, prompt: "Braille began developing his simplified system around", options: ["1804", "1824", "1854", "1900"], correctAnswer: "1824" },
        { id: "t16p1q10", number: 10, prompt: "Braille's six-dot cell can represent how many distinct combinations?", options: ["twelve", "twenty-six", "sixty-three", "one hundred"], correctAnswer: "sixty-three" },
        { id: "t16p1q11", number: 11, prompt: "Braille died from", options: ["an accident", "tuberculosis", "old age", "an unknown illness"], correctAnswer: "tuberculosis" },
        { id: "t16p1q12", number: 12, prompt: "Braille's own institute officially adopted his system in", options: ["1824", "1852", "1854", "1900"], correctAnswer: "1854" },
        { id: "t16p1q13", number: 13, prompt: "International standardisation of braille, especially for mathematics, required", options: ["no further effort", "considerable further decades of effort", "only a few years", "a single international meeting"], correctAnswer: "considerable further decades of effort" },
      ],
    },
  ],
};

const TEST16_P2 = {
  id: "t16-p2",
  title: "The Science of Antibiotic Resistance",
  topicArea: "Science",
  difficulty: "Moderate",
  paragraphs: [
    { label: "A", text: "Antibiotic resistance, the capacity of bacteria to survive exposure to antibiotic drugs that would otherwise effectively kill or meaningfully inhibit their growth, represents one of the most significant and rapidly escalating public health challenges currently confronting modern medicine, threatening to substantially undermine many routine medical procedures and treatments that have depended on effective antibiotics being reliably available for many decades." },
    { label: "B", text: "Resistance develops through natural evolutionary processes: within any sufficiently large bacterial population, some individual bacteria may possess genetic mutations that happen to confer at least partial survival advantage when exposed to a particular antibiotic. When that specific antibiotic is used, susceptible non-resistant bacteria are effectively killed off, while any comparatively resistant bacteria survive and continue reproducing, gradually increasing the overall proportion of resistant bacteria within the surviving population over successive generations, a textbook process of natural selection operating directly on bacterial populations under sustained selective drug pressure." },
    { label: "C", text: "Human behaviours and practices have significantly accelerated this naturally occurring evolutionary process well beyond its underlying natural background rate. Overuse and frequent misuse of antibiotics in human medicine, including inappropriately prescribing antibiotics for viral infections against which antibiotics have no meaningful therapeutic effect whatsoever, or patients failing to complete a full prescribed antibiotic course as directed, thereby allowing partially resistant bacteria to survive treatment, have contributed substantially to accelerating resistance development. Extensive antibiotic use in agricultural livestock farming, often for routine growth promotion purposes rather than genuine active disease treatment, represents a further significant contributing factor increasingly highlighted by public health researchers and policy experts alike." },
    { label: "D", text: "The practical consequences of rising antibiotic resistance are already measurably significant and growing. Infections caused by resistant bacterial strains typically require treatment with more expensive, frequently more toxic alternative antibiotics, or in an increasing number of genuinely serious documented cases, may become effectively untreatable using any currently available antibiotic medication whatsoever. Common medical procedures that depend fundamentally on effective antibiotic prophylaxis to prevent life-threatening infection, including routine surgery, cancer chemotherapy, and organ transplantation, could become measurably riskier and more dangerous to safely perform as antibiotic effectiveness continues to gradually but steadily decline worldwide." },
    { label: "E", text: "Addressing antibiotic resistance meaningfully requires coordinated action across multiple interconnected fronts simultaneously. Antibiotic stewardship programmes, which promote appropriately judicious antibiotic prescribing practices among healthcare providers, aim to meaningfully slow the pace of resistance development. Continued research investment into genuinely novel antibiotic compounds remains essential, particularly given that pharmaceutical companies have historically found antibiotic development considerably less immediately commercially attractive than other, more consistently profitable drug development areas. International cooperation and coordination, given that resistant bacterial strains can and demonstrably do spread readily across national borders through global travel and trade, is likewise widely considered genuinely essential for any meaningfully effective long-term global response strategy." },
  ],
  questionGroups: [
    {
      type: "matching_heading",
      options: [
        "Human practices that accelerate resistance development",
        "Coordinated action needed to address the problem",
        "The natural evolutionary process behind resistance",
        "A general introduction to antibiotic resistance",
        "Growing medical and practical consequences of resistance",
        "The discovery of the first antibiotic drug",
        "Comparing resistance rates across different countries",
      ],
      questions: [
        { id: "t16p2q14", number: 14, prompt: "Paragraph A", correctAnswer: "iv" },
        { id: "t16p2q15", number: 15, prompt: "Paragraph B", correctAnswer: "iii" },
        { id: "t16p2q16", number: 16, prompt: "Paragraph C", correctAnswer: "i" },
        { id: "t16p2q17", number: 17, prompt: "Paragraph D", correctAnswer: "v" },
        { id: "t16p2q18", number: 18, prompt: "Paragraph E", correctAnswer: "ii" },
      ],
    },
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t16p2q19", number: 19, prompt: "Resistance develops through natural ______ processes acting on bacterial populations.", acceptableAnswers: ["evolutionary"] },
        { id: "t16p2q20", number: 20, prompt: "Prescribing antibiotics for ______ infections has no meaningful therapeutic effect.", acceptableAnswers: ["viral"] },
        { id: "t16p2q21", number: 21, prompt: "Extensive antibiotic use in ______ farming is a significant contributing factor.", acceptableAnswers: ["agricultural", "livestock"] },
        { id: "t16p2q22", number: 22, prompt: "Resistant infections may require more expensive, more ______ alternative antibiotics.", acceptableAnswers: ["toxic"] },
        { id: "t16p2q23", number: 23, prompt: "Procedures like organ transplantation depend on effective antibiotic ______.", acceptableAnswers: ["prophylaxis"] },
        { id: "t16p2q24", number: 24, prompt: "Antibiotic ______ programmes promote judicious prescribing practices.", acceptableAnswers: ["stewardship"] },
        { id: "t16p2q25", number: 25, prompt: "Pharmaceutical companies find antibiotic development less commercially ______ than other areas.", acceptableAnswers: ["attractive"] },
        { id: "t16p2q26", number: 26, prompt: "Resistant bacteria can spread across national ______ through travel and trade.", acceptableAnswers: ["borders"] },
      ],
    },
  ],
};

const TEST16_P3 = {
  id: "t16-p3",
  title: "The Economics of Minimum Wage Policy",
  topicArea: "Economics",
  difficulty: "Harder",
  paragraphs: [
    { label: "A", text: "Minimum wage laws, which establish a legally mandated wage floor below which employers cannot legally compensate most categories of workers, represent one of the most extensively studied, empirically contested, and politically debated topics within contemporary labour economics, with the accumulated body of available empirical research producing notably mixed, sometimes seemingly directly contradictory, findings depending substantially on the specific methodology, geographic context, and particular time period a given study examines." },
    { label: "B", text: "Traditional, classical economic theory predicts that setting a minimum wage above the naturally prevailing market-clearing wage rate should, all else being genuinely equal, reduce overall employment levels, since employers facing higher mandated labour costs will rationally respond by hiring measurably fewer workers than they otherwise would have at a lower prevailing wage rate. This straightforward theoretical prediction has historically formed the core intellectual basis for many economists' longstanding scepticism regarding minimum wage policies as an effective tool for durably improving low-income workers' overall economic welfare." },
    { label: "C", text: "However, an influential body of more recent empirical research, particularly research using so-called \"natural experiment\" methodologies that carefully compare employment outcomes in neighbouring geographic areas with differing minimum wage levels, has notably found comparatively modest or, in certain specific documented cases, even statistically negligible negative employment effects from moderate minimum wage increases. Some economists have proposed monopsony theory, which posits that in labour markets where employers possess meaningful individual wage-setting power over their workers, perhaps due to limited genuine local job alternatives or other market frictions, a moderate, appropriately calibrated minimum wage increase could, under specific plausible circumstances, actually increase overall employment rather than reduce it, by directly countering employers' otherwise excessive individual wage-setting power in that particular local labour market." },
    { label: "D", text: "The genuine, ongoing empirical debate regarding minimum wage's net economic effects has substantial and direct practical policy significance, since many jurisdictions worldwide continue to actively debate appropriate minimum wage levels and structures. Economists broadly agree that the size of any minimum wage increase relative to prevailing local wage levels almost certainly matters considerably for ultimate employment outcomes, with larger, more aggressive increases considered generally more likely to produce measurable negative employment effects than smaller, more incremental ones, though considerable genuine disagreement persists regarding the precise, exact threshold at which meaningfully negative employment effects reliably begin to clearly emerge and outweigh any offsetting benefits." },
    { label: "E", text: "Beyond employment effects narrowly considered in isolation, minimum wage policy discussions increasingly and appropriately incorporate additional relevant considerations, including broader effects on income inequality and relative poverty reduction, potential effects on overall worker productivity and voluntary staff turnover rates, and complex, indirect interactions with other existing social welfare policies and programmes. This growing, welcome recognition that minimum wage's full net economic and social effects extend considerably beyond simple, narrowly measured employment counts has meaningfully shaped increasingly nuanced contemporary economic and policy analysis of the issue, moving well beyond earlier, comparatively simplistic theoretical debates." },
  ],
  questionGroups: [
    {
      type: "ynng",
      questions: [
        { id: "t16p3q27", number: 27, prompt: "Empirical research on minimum wage effects has produced consistent, unanimous findings.", correctAnswer: "NO" },
        { id: "t16p3q28", number: 28, prompt: "Classical economic theory predicts minimum wage increases could reduce employment.", correctAnswer: "YES" },
        { id: "t16p3q29", number: 29, prompt: "All natural experiment studies have found large negative employment effects.", correctAnswer: "NO" },
        { id: "t16p3q30", number: 30, prompt: "Monopsony theory suggests minimum wage increases could sometimes increase employment.", correctAnswer: "YES" },
        { id: "t16p3q31", number: 31, prompt: "Economists agree on the exact threshold at which negative effects reliably begin.", correctAnswer: "NO" },
        { id: "t16p3q32", number: 32, prompt: "Minimum wage discussions increasingly consider factors beyond employment counts alone.", correctAnswer: "YES" },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t16p3q33", number: 33, prompt: "What methodology compares employment outcomes in neighbouring areas with different minimum wages?", acceptableAnswers: ["natural experiment", "natural experiment methodologies"] },
        { id: "t16p3q34", number: 34, prompt: "What theory suggests employers can hold excessive wage-setting power in some labour markets?", acceptableAnswers: ["monopsony theory"] },
        { id: "t16p3q35", number: 35, prompt: "What factor do economists broadly agree matters for employment outcomes?", acceptableAnswers: ["the size of the increase", "size of the increase"] },
        { id: "t16p3q36", number: 36, prompt: "What broader issue, beyond employment, is increasingly considered in minimum wage debates?", acceptableAnswers: ["income inequality", "poverty reduction"] },
      ],
    },
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "The minimum wage debate",
      summaryTemplate: "Classical economic theory predicts that minimum wage increases above the market rate could reduce (37)______. However, more recent research using natural experiment methods has often found only modest negative effects. Monopsony theory suggests that in some labour markets, employers hold excessive wage-setting (38)______, meaning a moderate minimum wage increase could even increase employment. Economists broadly agree the (39)______ of any increase matters for outcomes. Contemporary analysis increasingly considers factors beyond employment, including income (40)______.",
      questions: [
        { id: "t16p3q37", number: 37, acceptableAnswers: ["employment"] },
        { id: "t16p3q38", number: 38, acceptableAnswers: ["power"] },
        { id: "t16p3q39", number: 39, acceptableAnswers: ["size"] },
        { id: "t16p3q40", number: 40, acceptableAnswers: ["inequality"] },
      ],
    },
  ],
};

const READING_TEST_16 = { id: "rtest-16", number: 16, passages: [TEST16_P1, TEST16_P2, TEST16_P3] };

/* ============================================================
   DATA: READING TEST 17
   ============================================================ */
const TEST17_P1 = {
  id: "t17-p1",
  title: "The History of Timekeeping",
  topicArea: "History",
  difficulty: "Easier",
  paragraphs: [
    { label: "A", text: "Humanity's earliest methods of tracking time relied primarily on observing consistent, predictable natural phenomena, including the sun's daily position in the sky, tracked using shadow-casting sundials in use across many ancient civilisations, and the moon's monthly phases, which formed the practical basis for many early calendar systems. These early natural methods, while genuinely useful for tracking broader daily and seasonal patterns, generally lacked the fine-grained precision required to reliably measure notably shorter, more precise intervals of time." },
    { label: "B", text: "Water clocks, known as clepsydrae in ancient Greek, represented an important early significant advance, measuring time through the steady, controlled, and comparatively more consistent flow of water between two connected containers, allowing reasonably practical timekeeping even during nighttime hours or overcast conditions when sundials became genuinely useless. Ancient Egyptian, Greek, and Chinese civilisations each independently developed and refined their own distinct water clock variants, some incorporating notably elaborate mechanical features for their era, including automated striking mechanisms and figures designed to mark specific passing hours." },
    { label: "C", text: "The mechanical clock, employing an escapement mechanism to regulate and control the steady release of stored energy, emerged in medieval Europe around the late thirteenth century, initially installed primarily in monasteries to reliably regulate the fixed daily prayer schedule, before subsequently spreading more broadly to prominent public clock towers in growing towns and cities. These early mechanical clocks, while representing a genuinely significant technical advance over earlier water-based methods, remained relatively inaccurate by later modern standards, commonly losing or gaining several minutes of measurable error per day even when properly maintained." },
    { label: "D", text: "Timekeeping accuracy improved dramatically with Christiaan Huygens's development of the pendulum clock in 1656, which exploited the notably consistent, regular period of a swinging pendulum to regulate timekeeping considerably more precisely than earlier mechanisms had achieved, reducing typical measurable error to just seconds per day rather than several minutes. Marine chronometers, precision timepieces specifically developed during the eighteenth century, most famously by English clockmaker John Harrison, further solved the long-standing, practically vital problem of accurately determining a ship's longitude at sea, since comparing accurately kept shipboard time against reliably observed local solar time allowed navigators to calculate their vessel's precise east-west position." },
    { label: "E", text: "The twentieth century introduced quartz clocks, exploiting the highly consistent, stable vibration frequency of a quartz crystal when subjected to an applied electric current, and, subsequently, atomic clocks, which measure time based on the extraordinarily precise and stable vibration frequency of individual atoms, achieving levels of accuracy so remarkably extreme that the very official international definition of a single second is now formally based on measurable atomic vibration rather than on any astronomical observation whatsoever, a striking, complete conceptual reversal from timekeeping's originally astronomical natural origins." },
  ],
  questionGroups: [
    {
      type: "tfng",
      questions: [
        { id: "t17p1q1", number: 1, prompt: "Sundials could measure time accurately at night.", correctAnswer: "FALSE" },
        { id: "t17p1q2", number: 2, prompt: "Water clocks could be used at night or in overcast conditions.", correctAnswer: "TRUE" },
        { id: "t17p1q3", number: 3, prompt: "Mechanical clocks were initially installed mainly in private homes.", correctAnswer: "FALSE" },
        { id: "t17p1q4", number: 4, prompt: "Early mechanical clocks were highly accurate by modern standards.", correctAnswer: "FALSE" },
        { id: "t17p1q5", number: 5, prompt: "Huygens's pendulum clock reduced typical error to seconds per day.", correctAnswer: "TRUE" },
        { id: "t17p1q6", number: 6, prompt: "The official definition of a second is now based on astronomical observation.", correctAnswer: "FALSE" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t17p1q7", number: 7, prompt: "Water clocks were known in ancient Greek as", options: ["chronometers", "clepsydrae", "escapements", "sundials"], correctAnswer: "clepsydrae" },
        { id: "t17p1q8", number: 8, prompt: "The mechanical clock's escapement mechanism regulates the release of", options: ["water", "stored energy", "sunlight", "sound"], correctAnswer: "stored energy" },
        { id: "t17p1q9", number: 9, prompt: "Early mechanical clocks were first installed mainly in", options: ["homes", "monasteries", "ships", "schools"], correctAnswer: "monasteries" },
        { id: "t17p1q10", number: 10, prompt: "The pendulum clock was developed by", options: ["John Harrison", "Christiaan Huygens", "an ancient Greek", "a Chinese inventor"], correctAnswer: "Christiaan Huygens" },
        { id: "t17p1q11", number: 11, prompt: "Marine chronometers helped solve the problem of determining a ship's", options: ["speed", "longitude", "cargo weight", "latitude only"], correctAnswer: "longitude" },
        { id: "t17p1q12", number: 12, prompt: "Quartz clocks rely on the vibration of a quartz crystal under", options: ["heat", "pressure", "an applied electric current", "sunlight"], correctAnswer: "an applied electric current" },
        { id: "t17p1q13", number: 13, prompt: "Atomic clocks measure time based on", options: ["pendulum swings", "water flow", "atomic vibration frequency", "solar position"], correctAnswer: "atomic vibration frequency" },
      ],
    },
  ],
};

const TEST17_P2 = {
  id: "t17-p2",
  title: "Carbon Capture Technology",
  topicArea: "Technology",
  difficulty: "Moderate",
  paragraphs: [
    { label: "A", text: "Carbon capture and storage, commonly abbreviated as CCS, refers to a group of technologies designed to capture carbon dioxide emissions produced at their industrial source, such as a power plant or cement factory, or, in newer approaches, directly from the surrounding atmosphere, before permanently storing this captured carbon dioxide underground or otherwise durably preventing it from meaningfully contributing to further atmospheric warming and climate change." },
    { label: "B", text: "Point-source capture, the more technologically mature and currently more widely deployed of the two broad approaches, captures carbon dioxide directly at large, concentrated industrial emission sources before it can be released into the wider atmosphere. Various distinct chemical and physical capture methods exist, including using specialised liquid solvents that chemically bind selectively with carbon dioxide molecules, allowing it to be subsequently separated from other exhaust gases and concentrated for storage or further use." },
    { label: "C", text: "Direct air capture, a considerably newer and currently substantially more technologically and economically challenging approach, instead attempts to extract carbon dioxide directly from ambient atmospheric air, where it exists at a vastly more dilute concentration than in a concentrated industrial exhaust stream, requiring proportionally far more energy and specialised processing equipment per tonne of carbon dioxide successfully captured. Despite these current significant cost and efficiency challenges, direct air capture holds a genuine theoretical advantage: it can, in principle, address emissions from smaller, diffuse, or otherwise genuinely difficult-to-capture sources, including emissions from aviation, agriculture, and existing legacy emissions already accumulated in the atmosphere from decades of past industrial activity." },
    { label: "D", text: "Once successfully captured, carbon dioxide must be permanently and safely stored or otherwise put to genuinely productive use. Geological storage, injecting captured carbon dioxide deep underground into suitable depleted oil and gas reservoirs or other appropriate deep geological formations, represents the most widely and currently practised storage approach. Alternative uses for captured carbon dioxide include incorporating it into manufactured building materials such as specialised concrete, or using it as a chemical feedstock input for various other industrial manufacturing processes, though these particular alternative uses currently account for only a comparatively small fraction of total captured carbon dioxide volumes worldwide." },
    { label: "E", text: "Critics of carbon capture technology raise several genuine and legitimate concerns, including its currently substantial cost relative to more straightforward emissions reduction through simply avoiding fossil fuel use altogether in the first place, and a related worry that continued investment in and reliance on carbon capture technology could inadvertently prolong continued fossil fuel use by providing a convenient technological justification for delaying more fundamental economic and energy transitions. Proponents, conversely, argue that carbon capture will likely prove genuinely essential for addressing emissions from certain industrial processes that currently lack any realistic practical alternative, and for eventually and meaningfully removing legacy carbon dioxide already present in the atmosphere from decades of historical past emissions." },
  ],
  questionGroups: [
    {
      type: "matching_heading",
      options: [
        "Concerns and counterarguments about relying on this technology",
        "Extracting carbon dioxide directly from the atmosphere",
        "A general introduction to carbon capture technology",
        "What happens to carbon dioxide after it is captured",
        "Capturing emissions directly at industrial sources",
        "The discovery of carbon dioxide as a greenhouse gas",
        "Government funding levels for carbon capture research",
      ],
      questions: [
        { id: "t17p2q14", number: 14, prompt: "Paragraph A", correctAnswer: "iii" },
        { id: "t17p2q15", number: 15, prompt: "Paragraph B", correctAnswer: "v" },
        { id: "t17p2q16", number: 16, prompt: "Paragraph C", correctAnswer: "ii" },
        { id: "t17p2q17", number: 17, prompt: "Paragraph D", correctAnswer: "iv" },
        { id: "t17p2q18", number: 18, prompt: "Paragraph E", correctAnswer: "i" },
      ],
    },
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t17p2q19", number: 19, prompt: "Point-source capture targets large, concentrated ______ emission sources.", acceptableAnswers: ["industrial"] },
        { id: "t17p2q20", number: 20, prompt: "Some capture methods use liquid ______ that chemically bind with carbon dioxide.", acceptableAnswers: ["solvents"] },
        { id: "t17p2q21", number: 21, prompt: "Direct air capture extracts carbon dioxide from ambient atmospheric ______.", acceptableAnswers: ["air"] },
        { id: "t17p2q22", number: 22, prompt: "Direct air capture can address emissions from diffuse sources like ______ and agriculture.", acceptableAnswers: ["aviation"] },
        { id: "t17p2q23", number: 23, prompt: "Geological storage injects carbon dioxide into depleted oil and gas ______.", acceptableAnswers: ["reservoirs"] },
        { id: "t17p2q24", number: 24, prompt: "Captured carbon dioxide can be incorporated into building materials such as ______.", acceptableAnswers: ["concrete"] },
        { id: "t17p2q25", number: 25, prompt: "Critics worry carbon capture could prolong continued ______ use.", acceptableAnswers: ["fossil fuel"] },
        { id: "t17p2q26", number: 26, prompt: "Proponents argue capture is essential for removing ______ carbon dioxide from the atmosphere.", acceptableAnswers: ["legacy"] },
      ],
    },
  ],
};

const TEST17_P3 = {
  id: "t17-p3",
  title: "The Neuroscience of Addiction",
  topicArea: "Neuroscience",
  difficulty: "Harder",
  paragraphs: [
    { label: "A", text: "Addiction, historically and still popularly often framed primarily as a moral failing or a straightforward simple lack of individual willpower, is now understood by the overwhelming majority of contemporary neuroscientists and addiction medicine specialists as a genuine chronic brain disorder, involving measurable, well-documented functional and structural changes to specific neural circuits governing reward processing, motivation, learning, memory, and behavioural self-control." },
    { label: "B", text: "Central to contemporary neuroscientific understanding of addiction is the brain's dopamine-based reward system, which under normal, healthy circumstances reinforces evolutionarily adaptive survival behaviours such as eating and social bonding by producing pleasurable subjective sensations. Addictive substances and, in some documented cases, certain addictive behaviours such as gambling, can artificially and often dramatically hijack this same natural evolved reward system, in some cases triggering dopamine release considerably more intense than any naturally occurring reward typically produces, and, critically, over repeated exposure, various neuroadaptive changes occur that progressively increase the felt need and craving for the addictive substance or behaviour while simultaneously and correspondingly reducing the pleasure derived from previously ordinary, everyday non-addictive rewards and activities." },
    { label: "C", text: "Repeated substance exposure also produces measurable, functionally significant changes within the brain's prefrontal cortex, the region primarily responsible for executive functions including careful planning, impulse control, and rational, weighed decision-making. These specific neuroadaptive changes help meaningfully explain addiction's characteristic, often deeply frustrating and clinically significant pattern of continued substance use despite clearly evident, mounting negative consequences, since the very brain regions genuinely necessary for effectively overriding strong, persistent cravings and impulses become themselves measurably impaired and less functionally effective through the addiction process itself." },
    { label: "D", text: "Genetic factors contribute meaningfully to individual variation in addiction vulnerability, with twin and family studies consistently suggesting that genetic factors account for approximately forty to sixty percent of an individual's overall relative risk of developing a significant substance use disorder, though the precise specific genes and underlying biological mechanisms involved remain an active, still incompletely resolved area of ongoing scientific research. Environmental factors, including early-life chronic stress, various forms of childhood trauma, and specific social context, interact in complex, still incompletely understood ways with these underlying genetic predispositions to meaningfully influence an individual's overall addiction risk." },
    { label: "E", text: "This substantially revised contemporary neuroscientific understanding of addiction carries significant practical implications for treatment approaches, generally favouring comprehensive medical and behavioural interventions specifically targeting the underlying neurological changes over approaches relying primarily on simple punishment or moral judgment of the affected individual. Effective evidence-based treatments frequently combine medication specifically designed to help meaningfully normalise disrupted brain chemistry with behavioural therapies aimed at systematically rebuilding impaired impulse control and healthier coping mechanisms, reflecting addiction's now well-established genuine status as a treatable medical condition rather than simply a straightforward, uncomplicated moral failing." },
  ],
  questionGroups: [
    {
      type: "ynng",
      questions: [
        { id: "t17p3q27", number: 27, prompt: "Addiction is now understood by most neuroscientists as simply a moral failing.", correctAnswer: "NO" },
        { id: "t17p3q28", number: 28, prompt: "The dopamine reward system normally reinforces behaviours like eating and social bonding.", correctAnswer: "YES" },
        { id: "t17p3q29", number: 29, prompt: "Addictive substances can trigger dopamine release more intense than natural rewards.", correctAnswer: "YES" },
        { id: "t17p3q30", number: 30, prompt: "The prefrontal cortex becomes more effective at impulse control through addiction.", correctAnswer: "NO" },
        { id: "t17p3q31", number: 31, prompt: "Genetic factors account for the entire risk of developing addiction.", correctAnswer: "NO" },
        { id: "t17p3q32", number: 32, prompt: "Effective treatments often combine medication with behavioural therapies.", correctAnswer: "YES" },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t17p3q33", number: 33, prompt: "What brain system is central to understanding addiction, based on a certain neurotransmitter?", acceptableAnswers: ["dopamine-based reward system", "dopamine reward system"] },
        { id: "t17p3q34", number: 34, prompt: "What brain region is primarily responsible for impulse control and decision-making?", acceptableAnswers: ["prefrontal cortex", "the prefrontal cortex"] },
        { id: "t17p3q35", number: 35, prompt: "Approximately what percentage of addiction risk is attributed to genetic factors?", acceptableAnswers: ["forty to sixty percent", "40 to 60 percent", "40-60%"] },
        { id: "t17p3q36", number: 36, prompt: "What kind of early-life factor can interact with genetic predisposition to influence addiction risk?", acceptableAnswers: ["chronic stress", "childhood trauma"] },
      ],
    },
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Rethinking addiction as a brain disorder",
      summaryTemplate: "Addiction is now understood as a chronic brain (37)______ rather than simply a moral failing. Addictive substances hijack the brain's dopamine-based reward (38)______, increasing craving while reducing pleasure from ordinary activities. Repeated use also impairs the prefrontal cortex, weakening impulse (39)______. Genetic factors account for a substantial share of individual risk, interacting with environmental factors such as early-life (40)______.",
      questions: [
        { id: "t17p3q37", number: 37, acceptableAnswers: ["disorder"] },
        { id: "t17p3q38", number: 38, acceptableAnswers: ["system"] },
        { id: "t17p3q39", number: 39, acceptableAnswers: ["control"] },
        { id: "t17p3q40", number: 40, acceptableAnswers: ["stress", "trauma"] },
      ],
    },
  ],
};

const READING_TEST_17 = { id: "rtest-17", number: 17, passages: [TEST17_P1, TEST17_P2, TEST17_P3] };

/* ============================================================
   DATA: READING TEST 18
   ============================================================ */
const TEST18_P1 = {
  id: "t18-p1",
  title: "The Domestication of Dogs",
  topicArea: "History",
  difficulty: "Easier",
  paragraphs: [
    { label: "A", text: "Dogs are widely recognised as the first animal species domesticated by humans, with genetic and archaeological evidence suggesting this process began at least fifteen thousand years ago, and possibly considerably earlier, well before the development of settled agriculture, making dogs unique among domesticated animals in having been domesticated by hunter-gatherer societies rather than by already-established farming communities." },
    { label: "B", text: "The precise process by which wolves became dogs remains a subject of genuine ongoing scientific debate, though the most widely accepted current theory suggests a largely self-domestication process, in which comparatively bolder, less fearful wolves began scavenging deliberately near human hunter-gatherer settlements, gradually forming an increasingly close mutually beneficial relationship over many successive generations, rather than humans deliberately and consciously capturing and taming wild wolf pups from the outset of the process, as earlier historical theories had often assumed." },
    { label: "C", text: "Genetic studies comparing modern dogs to wolves have identified numerous specific genetic changes associated with domestication, including alterations affecting digestion, notably an enhanced capacity to efficiently digest starches, reflecting dogs' close historical dietary association with human settlements and agricultural food waste, and changes affecting behaviour and temperament, generally producing reduced fear responses and measurably increased sociability toward humans compared to wild wolves." },
    { label: "D", text: "Where and precisely when dog domestication first occurred remains genuinely disputed among researchers, with some genetic evidence suggesting a single domestication event occurring somewhere in Eurasia, while other competing genetic evidence has been interpreted by some researchers as suggesting two entirely separate domestication events may have occurred independently, one in eastern Eurasia and one in western Eurasia, with eastern dog lineages potentially later largely displacing earlier western lineages, though this particular dual-domestication interpretation remains genuinely and actively contested among specialists in the field." },
    { label: "E", text: "Regardless of the exact, precise details of dogs' specific origin, their subsequent relationship with humans has proven remarkably durable and adaptable across thousands of subsequent years, with dogs having been selectively bred over subsequent millennia for an extraordinarily diverse range of specialised working purposes, including hunting assistance, vigilant guarding, herding of livestock, and, increasingly in more recent centuries, simple companionship, resulting in the remarkable and striking physical and behavioural diversity of modern dog breeds observed today, a diversity considerably greater than that found within almost any other single domesticated animal species." },
  ],
  questionGroups: [
    {
      type: "tfng",
      questions: [
        { id: "t18p1q1", number: 1, prompt: "Dogs were domesticated by settled farming communities rather than hunter-gatherers.", correctAnswer: "FALSE" },
        { id: "t18p1q2", number: 2, prompt: "The currently favoured theory suggests wolves largely self-domesticated.", correctAnswer: "TRUE" },
        { id: "t18p1q3", number: 3, prompt: "Dogs have an enhanced capacity to digest starches compared to wolves.", correctAnswer: "TRUE" },
        { id: "t18p1q4", number: 4, prompt: "All researchers agree domestication happened in a single location.", correctAnswer: "FALSE" },
        { id: "t18p1q5", number: 5, prompt: "Dogs have been bred for a wide range of specialised working purposes.", correctAnswer: "TRUE" },
        { id: "t18p1q6", number: 6, prompt: "Modern dog breeds show less diversity than most other domesticated species.", correctAnswer: "FALSE" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t18p1q7", number: 7, prompt: "Dog domestication is estimated to have begun at least", options: ["1,500 years ago", "5,000 years ago", "15,000 years ago", "50,000 years ago"], correctAnswer: "15,000 years ago" },
        { id: "t18p1q8", number: 8, prompt: "The self-domestication theory suggests wolves that were bolder and less fearful", options: ["were hunted first", "began scavenging near settlements", "were avoided by early humans", "migrated away from humans"], correctAnswer: "began scavenging near settlements" },
        { id: "t18p1q9", number: 9, prompt: "Genetic changes in dogs affecting behaviour generally produced", options: ["increased fear responses", "reduced sociability", "reduced fear and increased sociability", "no measurable change"], correctAnswer: "reduced fear and increased sociability" },
        { id: "t18p1q10", number: 10, prompt: "Some genetic evidence suggests domestication may have occurred", options: ["only in the Americas", "twice, in eastern and western Eurasia", "only after agriculture began", "in Africa exclusively"], correctAnswer: "twice, in eastern and western Eurasia" },
        { id: "t18p1q11", number: 11, prompt: "According to some researchers, eastern dog lineages may have", options: ["gone extinct", "displaced earlier western lineages", "never mixed with western lineages", "evolved independently of wolves"], correctAnswer: "displaced earlier western lineages" },
        { id: "t18p1q12", number: 12, prompt: "Dogs have been selectively bred for purposes including", options: ["only guarding", "hunting, guarding, herding, and companionship", "only companionship", "only herding"], correctAnswer: "hunting, guarding, herding, and companionship" },
        { id: "t18p1q13", number: 13, prompt: "The passage describes dog breed diversity as", options: ["unremarkable", "considerably greater than most other domesticated species", "declining over time", "limited to a few breeds"], correctAnswer: "considerably greater than most other domesticated species" },
      ],
    },
  ],
};

const TEST18_P2 = {
  id: "t18-p2",
  title: "Wind Power Technology",
  topicArea: "Technology",
  difficulty: "Moderate",
  paragraphs: [
    { label: "A", text: "Harnessing wind energy for practical human purposes has a history spanning many centuries, from early windmills used for grinding grain and pumping water in regions such as Persia and later medieval Europe, to the modern wind turbine, a considerably more technologically sophisticated device that converts kinetic wind energy directly into electrical power through rotating blades connected to an internal electrical generator." },
    { label: "B", text: "Modern wind turbines operate according to relatively straightforward underlying physical principles: wind flowing across specially shaped turbine blades generates aerodynamic lift, causing the blades and their connected central rotor to rotate; this rotational mechanical energy is then converted into usable electrical energy via a generator, typically after being appropriately adjusted through a gearbox to achieve the considerably higher rotational speeds most electrical generators require to efficiently function and produce electricity." },
    { label: "C", text: "Turbine size and corresponding power generation capacity have increased dramatically over recent decades, with contemporary offshore wind turbines now commonly reaching heights exceeding 150 metres and generating individual capacities of ten megawatts or more, sufficient in principle to power several thousand typical homes from a single turbine alone. This substantial scaling trend has been driven partly by genuine underlying physics, since larger turbines can capture proportionally more available wind energy per turbine installed, and partly by the practical economics of offshore wind farm construction, where fixed installation costs are more effectively spread across correspondingly larger individual turbine capacity." },
    { label: "D", text: "Wind power's inherent intermittency, the reality that wind speed and hence available power generation naturally varies considerably and is never fully and reliably predictable or controllable, presents a genuine ongoing challenge for electrical grid operators, who must carefully and continuously balance overall electricity supply against fluctuating real-time demand. Various approaches help meaningfully manage this inherent variability, including maintaining diverse geographically distributed wind farms, since wind conditions typically vary somewhat independently across different locations, combining wind power with other complementary generation sources, and, increasingly, pairing wind generation with dedicated grid-scale battery storage systems specifically designed to help smooth output fluctuations over time." },
    { label: "E", text: "Despite wind power's now well-established status as one of the most genuinely cost-competitive sources of new electricity generation capacity in many regions worldwide, its continued expansion faces certain persistent practical challenges, including local community opposition in some areas related to visual landscape impact or, for some individuals, noise concerns, documented impacts on some bird and bat populations near turbine sites, and the practical challenge of constructing adequate additional transmission infrastructure to reliably connect frequently remote, wind-rich locations to population centres where the generated electricity is ultimately needed and consumed." },
  ],
  questionGroups: [
    {
      type: "matching_heading",
      options: [
        "Challenges of unpredictable wind availability",
        "The basic physical principles behind turbine operation",
        "Remaining obstacles to further wind power expansion",
        "A brief history of harnessing wind energy",
        "The dramatic growth in turbine size and output",
        "Government subsidies for offshore wind projects",
        "Comparing wind power costs across different countries",
      ],
      questions: [
        { id: "t18p2q14", number: 14, prompt: "Paragraph A", correctAnswer: "iv" },
        { id: "t18p2q15", number: 15, prompt: "Paragraph B", correctAnswer: "ii" },
        { id: "t18p2q16", number: 16, prompt: "Paragraph C", correctAnswer: "v" },
        { id: "t18p2q17", number: 17, prompt: "Paragraph D", correctAnswer: "i" },
        { id: "t18p2q18", number: 18, prompt: "Paragraph E", correctAnswer: "iii" },
      ],
    },
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t18p2q19", number: 19, prompt: "Early windmills were used for grinding grain and ______ water.", acceptableAnswers: ["pumping"] },
        { id: "t18p2q20", number: 20, prompt: "Wind flowing across turbine blades generates aerodynamic ______.", acceptableAnswers: ["lift"] },
        { id: "t18p2q21", number: 21, prompt: "A ______ adjusts rotational speed before it reaches the generator.", acceptableAnswers: ["gearbox"] },
        { id: "t18p2q22", number: 22, prompt: "Contemporary offshore turbines can exceed ______ metres in height.", acceptableAnswers: ["150"] },
        { id: "t18p2q23", number: 23, prompt: "Wind power's natural variability is referred to as its ______.", acceptableAnswers: ["intermittency"] },
        { id: "t18p2q24", number: 24, prompt: "Pairing wind power with grid-scale ______ storage helps smooth output fluctuations.", acceptableAnswers: ["battery"] },
        { id: "t18p2q25", number: 25, prompt: "Some communities oppose wind farms due to visual or ______ concerns.", acceptableAnswers: ["noise"] },
        { id: "t18p2q26", number: 26, prompt: "New transmission ______ is needed to connect remote wind farms to cities.", acceptableAnswers: ["infrastructure"] },
      ],
    },
  ],
};

const TEST18_P3 = {
  id: "t18-p3",
  title: "The Ethics of Genetic Screening",
  topicArea: "Ethics",
  difficulty: "Harder",
  paragraphs: [
    { label: "A", text: "Advances in genetic sequencing technology have dramatically reduced the cost and increased the speed and accessibility of genetic screening, tests that analyse an individual's DNA to identify genetic variants associated with inherited disease risk, carrier status for recessive genetic conditions, or, increasingly and more controversially, various other non-medical personal traits, raising a genuinely complex and rapidly evolving set of ethical questions that existing medical, legal, and social frameworks have often struggled to keep pace with." },
    { label: "B", text: "Prenatal and preimplantation genetic screening, testing embryos or developing fetuses for specific genetic conditions before birth, allows prospective parents to make more genuinely informed reproductive decisions, but raises genuinely difficult ethical questions regarding which specific conditions reasonably warrant testing, how expectant parents should be adequately supported in interpreting inherently probabilistic and sometimes genuinely uncertain genetic risk information, and broader societal concerns regarding whether widespread selective screening practices might inadvertently contribute to genuine stigmatisation of individuals currently living with the very same screened-for genetic conditions." },
    { label: "C", text: "Direct-to-consumer genetic testing services, which allow ordinary individual members of the public to submit a genetic sample directly for analysis without requiring a doctor's medical referral or accompanying professional genetic counselling support, have proliferated rapidly in recent years, raising particular additional concerns regarding the interpretation of inherently complex, probabilistic genetic risk information by individuals who may reasonably lack adequate professional medical or genetic counselling context to fully understand what a given result genuinely does and does not reliably indicate about their actual personal health risk or prognosis." },
    { label: "D", text: "Genetic privacy represents a further area of significant and growing ethical concern, given that genetic information is inherently uniquely identifying and, critically, also directly and unavoidably relevant to an individual's biological relatives, who did not themselves personally consent to having their own genetic information indirectly revealed or implicated through a family member's independent decision to undergo testing. Concerns regarding potential genetic discrimination, the possibility that employers or insurance companies might improperly use genetic information to make consequential decisions about employment or insurance coverage eligibility, have prompted various legal protections in some jurisdictions, though meaningful protection gaps and enforcement challenges reportedly remain in many other jurisdictions worldwide." },
    { label: "E", text: "As genetic screening technology continues to advance and become progressively more affordable and accessible, and as the specific range of conditions and traits that can be reliably tested for continues to meaningfully expand, ongoing and genuinely difficult societal conversations regarding appropriate limits, meaningful informed consent standards, and equitable access to both testing itself and any resulting necessary genetic counselling support will likely remain persistently necessary, with many prominent bioethicists arguing that technological capability alone should not, by itself, straightforwardly determine what genetic testing practices are ultimately deemed ethically appropriate or socially desirable to actually implement in practice." },
  ],
  questionGroups: [
    {
      type: "matching_ending",
      options: [
        "reduced the cost and increased accessibility of testing.",
        "which conditions warrant testing and potential stigmatisation.",
        "adequate professional counselling support.",
        "uniquely identifying and relevant to relatives.",
        "determine what testing practices are ethically appropriate.",
        "employers using genetic data in hiring decisions.",
        "eliminating all forms of genetic disease.",
        "using genetic information for advertising purposes.",
      ],
      questions: [
        { id: "t18p3q27", number: 27, prompt: "Advances in sequencing technology have", correctAnswer: "reduced the cost and increased accessibility of testing." },
        { id: "t18p3q28", number: 28, prompt: "Prenatal genetic screening raises difficult questions about", correctAnswer: "which conditions warrant testing and potential stigmatisation." },
        { id: "t18p3q29", number: 29, prompt: "Direct-to-consumer testing users may lack", correctAnswer: "adequate professional counselling support." },
        { id: "t18p3q30", number: 30, prompt: "Genetic information is considered especially sensitive because it is", correctAnswer: "uniquely identifying and relevant to relatives." },
        { id: "t18p3q31", number: 31, prompt: "Genetic discrimination concerns relate to the possibility of", correctAnswer: "employers using genetic data in hiring decisions." },
        { id: "t18p3q32", number: 32, prompt: "Bioethicists argue that technological capability alone should not", correctAnswer: "determine what testing practices are ethically appropriate." },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t18p3q33", number: 33, prompt: "What type of screening tests embryos or fetuses before birth?", acceptableAnswers: ["prenatal genetic screening", "preimplantation genetic screening"] },
        { id: "t18p3q34", number: 34, prompt: "What type of testing service allows individuals to test without a doctor's referral?", acceptableAnswers: ["direct-to-consumer genetic testing", "direct-to-consumer testing"] },
        { id: "t18p3q35", number: 35, prompt: "What could employers or insurers improperly do with genetic information?", acceptableAnswers: ["discriminate", "genetic discrimination"] },
        { id: "t18p3q36", number: 36, prompt: "What kind of standards will remain necessary as testing technology expands?", acceptableAnswers: ["informed consent standards", "consent standards"] },
      ],
    },
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Ethical questions raised by genetic testing",
      summaryTemplate: "Advances in genetic sequencing have made testing cheaper and more (37)______, raising complex ethical questions. Prenatal screening allows informed reproductive decisions but raises concerns about (38)______ of people living with screened-for conditions. Direct-to-consumer tests often lack professional (39)______ support, risking misinterpretation of results. Genetic information is uniquely sensitive because it also affects biological (40)______ who never consented to testing.",
      questions: [
        { id: "t18p3q37", number: 37, acceptableAnswers: ["accessible"] },
        { id: "t18p3q38", number: 38, acceptableAnswers: ["stigmatisation", "stigmatization"] },
        { id: "t18p3q39", number: 39, acceptableAnswers: ["counselling", "counseling"] },
        { id: "t18p3q40", number: 40, acceptableAnswers: ["relatives"] },
      ],
    },
  ],
};

const READING_TEST_18 = { id: "rtest-18", number: 18, passages: [TEST18_P1, TEST18_P2, TEST18_P3] };

/* ============================================================
   DATA: READING TEST 19
   ============================================================ */
const TEST19_P1 = {
  id: "t19-p1",
  title: "The History of Firefighting",
  topicArea: "History",
  difficulty: "Easier",
  paragraphs: [
    { label: "A", text: "Organised efforts to combat destructive urban fires date back to antiquity, with ancient Rome maintaining what is generally considered one of history's first organised firefighting forces, the Vigiles, established by Emperor Augustus around 6 CE following a series of particularly devastating fires that had repeatedly swept through the densely built ancient city, destroying large sections of closely packed wooden and mud-brick housing." },
    { label: "B", text: "For many subsequent centuries following Rome's decline, firefighting in most European cities remained a comparatively disorganised, largely ad hoc community responsibility, typically relying on volunteer bucket brigades, ordinary citizens hastily passing buckets of water hand to hand from a nearby water source to help contain a fire, a method that proved reasonably effective for smaller, contained fires but was often genuinely overwhelmed when confronting larger, rapidly spreading urban conflagrations, particularly in densely built cities constructed predominantly from highly flammable wood." },
    { label: "C", text: "The Great Fire of London in 1666, which destroyed a substantial portion of the historic city over the course of several devastating days, prompted significant meaningful reforms to urban firefighting and building practices, including new building regulations mandating the use of considerably more fire-resistant brick and stone construction rather than traditional wood, and, notably, the eventual establishment of dedicated, organised insurance company fire brigades, since fire insurance companies, having a genuine direct significant financial stake in minimising their own insured properties' fire damage and associated payout costs, found it economically sensible to fund and maintain their own dedicated professional firefighting resources." },
    { label: "D", text: "The nineteenth century saw firefighting become increasingly professionalised and standardised across many major cities worldwide, with the establishment of municipal, publicly funded fire departments staffed by trained, salaried professional firefighters rather than relying primarily on volunteers or narrowly self-interested private insurance companies. Technological innovations during this same broad period, including steam-powered fire engines and, crucially, significantly improved water supply infrastructure, including dedicated fire hydrants connected to reliable pressurised municipal water systems, dramatically improved firefighters' practical capacity to respond quickly and effectively to reported fires." },
    { label: "E", text: "Contemporary firefighting has continued to evolve considerably, incorporating advanced specialised equipment, standardised professional training protocols, and an expanded scope of responsibilities considerably extending well beyond simply extinguishing fires to include emergency medical response, hazardous materials handling, and technical rescue operations. Modern fire prevention efforts, including standardised building codes, mandatory smoke detector requirements, and public fire safety education campaigns, have also contributed substantially to measurably reducing the overall frequency and severity of major destructive urban fires compared to historical patterns observed in earlier centuries." },
  ],
  questionGroups: [
    {
      type: "tfng",
      questions: [
        { id: "t19p1q1", number: 1, prompt: "The Vigiles were established in ancient Rome by Emperor Augustus.", correctAnswer: "TRUE" },
        { id: "t19p1q2", number: 2, prompt: "Volunteer bucket brigades were always effective against large urban fires.", correctAnswer: "FALSE" },
        { id: "t19p1q3", number: 3, prompt: "The Great Fire of London led to new fire-resistant building regulations.", correctAnswer: "TRUE" },
        { id: "t19p1q4", number: 4, prompt: "Insurance company fire brigades were established before the Great Fire of London.", correctAnswer: "FALSE" },
        { id: "t19p1q5", number: 5, prompt: "Municipal fire departments staffed by professionals emerged in the nineteenth century.", correctAnswer: "TRUE" },
        { id: "t19p1q6", number: 6, prompt: "Modern firefighters' responsibilities are limited exclusively to extinguishing fires.", correctAnswer: "FALSE" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t19p1q7", number: 7, prompt: "The Vigiles were established around", options: ["6 CE", "1666", "1800", "1900"], correctAnswer: "6 CE" },
        { id: "t19p1q8", number: 8, prompt: "Bucket brigades relied on", options: ["steam engines", "ordinary citizens passing water buckets", "professional firefighters", "insurance companies"], correctAnswer: "ordinary citizens passing water buckets" },
        { id: "t19p1q9", number: 9, prompt: "The Great Fire of London occurred in", options: ["1566", "1666", "1766", "1866"], correctAnswer: "1666" },
        { id: "t19p1q10", number: 10, prompt: "Insurance companies funded fire brigades because they", options: ["were required to by law", "had a financial stake in reducing damage", "wanted good publicity", "were forced by the government"], correctAnswer: "had a financial stake in reducing damage" },
        { id: "t19p1q11", number: 11, prompt: "Nineteenth-century innovations included steam-powered fire engines and improved", options: ["road networks", "water supply infrastructure", "building height regulations", "insurance policies"], correctAnswer: "water supply infrastructure" },
        { id: "t19p1q12", number: 12, prompt: "Modern firefighting responsibilities now include", options: ["only fire extinguishing", "emergency medical response and hazardous materials handling", "only building inspections", "only training new firefighters"], correctAnswer: "emergency medical response and hazardous materials handling" },
        { id: "t19p1q13", number: 13, prompt: "Modern fire prevention efforts include building codes and mandatory", options: ["insurance", "smoke detectors", "sprinkler removal", "wooden construction"], correctAnswer: "smoke detectors" },
      ],
    },
  ],
};

const TEST19_P2 = {
  id: "t19-p2",
  title: "The Physics of Earthquakes and Seismology",
  topicArea: "Science",
  difficulty: "Moderate",
  paragraphs: [
    { label: "A", text: "Earthquakes result from the sudden release of accumulated stress along fractures in the Earth's crust known as faults, most commonly occurring at or near the boundaries between the large rigid tectonic plates that together comprise the Earth's outer rocky shell, though earthquakes can also occur, generally less frequently and less severely, within plate interiors due to more localised, complex regional geological stresses." },
    { label: "B", text: "As tectonic plates gradually move relative to one another, friction along fault lines temporarily prevents smooth, continuous movement, causing mechanical stress to gradually and steadily accumulate over time, sometimes across many years or even decades. When accumulated stress eventually exceeds the fault's frictional resistance capacity, a sudden, rapid slip occurs, releasing accumulated stored energy as seismic waves that propagate outward through the surrounding solid earth, producing the ground shaking that humans directly and often alarmingly experience during an earthquake event." },
    { label: "C", text: "Seismologists measure earthquake magnitude, an estimate of the total energy released at an earthquake's source, using the moment magnitude scale, which has largely superseded the older, more limited Richter scale for most large earthquakes in professional and scientific usage. Because the scale is logarithmic, each whole-number increase represents roughly a thirty-two-fold increase in released energy, meaning a magnitude seven earthquake releases dramatically, vastly more energy than a magnitude five earthquake, a difference considerably larger and more dramatic than the numbers alone might initially suggest to a non-specialist." },
    { label: "D", text: "Earthquake prediction, reliably forecasting the precise specific time, location, and magnitude of a future earthquake before it actually occurs, remains genuinely and persistently beyond current scientific capability despite many decades of dedicated ongoing research effort, since the specific complex underlying physical conditions that ultimately trigger a particular fault's sudden rupture are not yet sufficiently well understood or reliably measurable in advance to support genuinely accurate prediction. Seismologists can, however, meaningfully estimate longer-term earthquake probability for a given region based on historical earthquake activity patterns and careful measurement of ongoing accumulated tectonic stress, informing appropriate regional building codes and public safety preparedness planning." },
    { label: "E", text: "Earthquake early warning systems, now operational in several genuinely earthquake-prone regions worldwide, represent a meaningfully different and more technically achievable approach: rather than predicting an earthquake before it occurs, these systems detect an earthquake's initial, faster-travelling but generally less damaging seismic waves and rapidly issue automated public warnings mere seconds to perhaps a minute or so before the arrival of the later, typically more damaging seismic waves, providing valuable, if often frustratingly brief, additional time for people to take basic protective safety action or for critical infrastructure systems to automatically shut down safely." },
  ],
  questionGroups: [
    {
      type: "matching_heading",
      options: [
        "Why reliable earthquake prediction remains impossible",
        "How stress builds and releases along fault lines",
        "A different, more achievable early warning approach",
        "How earthquake energy is measured and compared",
        "Where and why earthquakes generally occur",
        "The history of the first seismograph",
        "International cooperation on earthquake relief efforts",
      ],
      questions: [
        { id: "t19p2q14", number: 14, prompt: "Paragraph A", correctAnswer: "v" },
        { id: "t19p2q15", number: 15, prompt: "Paragraph B", correctAnswer: "ii" },
        { id: "t19p2q16", number: 16, prompt: "Paragraph C", correctAnswer: "iv" },
        { id: "t19p2q17", number: 17, prompt: "Paragraph D", correctAnswer: "i" },
        { id: "t19p2q18", number: 18, prompt: "Paragraph E", correctAnswer: "iii" },
      ],
    },
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t19p2q19", number: 19, prompt: "Earthquakes result from sudden stress release along fractures called ______.", acceptableAnswers: ["faults"] },
        { id: "t19p2q20", number: 20, prompt: "Most earthquakes occur near boundaries between rigid ______ plates.", acceptableAnswers: ["tectonic"] },
        { id: "t19p2q21", number: 21, prompt: "Released energy travels outward as ______ waves.", acceptableAnswers: ["seismic"] },
        { id: "t19p2q22", number: 22, prompt: "Seismologists now mainly use the moment magnitude scale rather than the older ______ scale.", acceptableAnswers: ["richter", "Richter"] },
        { id: "t19p2q23", number: 23, prompt: "Each whole-number increase on the scale represents roughly a ______-fold increase in energy.", acceptableAnswers: ["thirty-two", "32"] },
        { id: "t19p2q24", number: 24, prompt: "Reliable earthquake ______ remains beyond current scientific capability.", acceptableAnswers: ["prediction"] },
        { id: "t19p2q25", number: 25, prompt: "Early warning systems detect an earthquake's faster, initial seismic ______.", acceptableAnswers: ["waves"] },
        { id: "t19p2q26", number: 26, prompt: "Early warnings can provide seconds to about a ______ of extra time.", acceptableAnswers: ["minute"] },
      ],
    },
  ],
};

const TEST19_P3 = {
  id: "t19-p3",
  title: "The Economics of Carbon Trading",
  topicArea: "Economics",
  difficulty: "Harder",
  paragraphs: [
    { label: "A", text: "Carbon trading, more formally known as emissions trading or cap-and-trade, represents a widely adopted market-based policy approach to reducing greenhouse gas emissions, operating on the underlying economic principle that emissions reductions should, in aggregate, occur wherever they can be achieved at the genuinely lowest overall economic cost across an entire regulated economy, rather than mandating identical, uniform reductions from every individual regulated emitting entity regardless of that entity's specific underlying cost structure or abatement options." },
    { label: "B", text: "Under a typical cap-and-trade system, a regulatory government authority establishes an overall binding limit, or \"cap,\" on total permitted emissions within a specific covered economic sector or broader economy, then distributes or auctions a corresponding number of individual tradeable emissions permits, each permit authorising the legal emission of one tonne of carbon dioxide or its recognised equivalent. Regulated entities that can reduce their own emissions relatively cheaply are financially incentivised to do so and subsequently sell any resulting surplus unused permits to entities facing comparatively higher internal abatement costs, theoretically achieving the required aggregate emissions reduction target at the genuinely lowest possible total combined economic cost across the entire covered system." },
    { label: "C", text: "The European Union's Emissions Trading System, established in 2005, represents the world's largest and longest continuously operating carbon market, though its early operational years were notably marked by a persistent oversupply of available permits, itself driven by a combination of overly generous initial free permit allocations and the significant, largely unanticipated 2008 global financial crisis, which substantially reduced industrial production and correspondingly emissions well below original regulatory projections, resulting in a persistently low, largely ineffective carbon price that provided insufficient genuine economic incentive for meaningfully deeper emissions reductions during that particular early period." },
    { label: "D", text: "Carbon taxes represent a genuine alternative market-based policy approach, directly setting a fixed price per tonne of emitted carbon dioxide rather than directly setting an overall aggregate emissions quantity limit as cap-and-trade systems do. Economists continue to actively and genuinely debate the relative practical merits of carbon taxes versus cap-and-trade systems, with carbon taxes generally offering considerably greater inherent price certainty and predictability for regulated businesses, while cap-and-trade systems offer correspondingly greater certainty regarding the precise achieved quantity of emissions reductions, though carbon prices under a trading system can, as the EU's own early experience clearly illustrated, prove genuinely volatile and unpredictable in practice." },
    { label: "E", text: "Critics of carbon trading raise several genuine, substantive concerns, including the persistent risk of \"carbon leakage,\" in which regulated, emissions-intensive production activities and associated jobs simply relocate entirely to jurisdictions with less stringent or entirely absent carbon regulations, thereby providing no genuine net global emissions benefit whatsoever while imposing real economic costs on the original regulating jurisdiction, and legitimate concerns regarding the accurate integrity and reliability of carbon offset credits specifically, which some critics argue have not always demonstrably represented genuine additional emissions reductions that would not otherwise have occurred anyway even without the offset programme's existence and associated funding." },
  ],
  questionGroups: [
    {
      type: "ynng",
      questions: [
        { id: "t19p3q27", number: 27, prompt: "Cap-and-trade aims to achieve emissions reductions at the lowest overall economic cost.", correctAnswer: "YES" },
        { id: "t19p3q28", number: 28, prompt: "Under cap-and-trade, every regulated entity must reduce emissions by an identical amount.", correctAnswer: "NO" },
        { id: "t19p3q29", number: 29, prompt: "The EU Emissions Trading System has always maintained a consistently high carbon price.", correctAnswer: "NO" },
        { id: "t19p3q30", number: 30, prompt: "Carbon taxes set a fixed price rather than an emissions quantity limit.", correctAnswer: "YES" },
        { id: "t19p3q31", number: 31, prompt: "Carbon leakage refers to production relocating to less regulated jurisdictions.", correctAnswer: "YES" },
        { id: "t19p3q32", number: 32, prompt: "All carbon offset credits are universally regarded as fully reliable.", correctAnswer: "NO" },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t19p3q33", number: 33, prompt: "What is the overall binding limit on emissions called in a cap-and-trade system?", acceptableAnswers: ["cap", "the cap"] },
        { id: "t19p3q34", number: 34, prompt: "What system, established in 2005, is the world's largest carbon market?", acceptableAnswers: ["eu emissions trading system", "european union emissions trading system", "the eu ets"] },
        { id: "t19p3q35", number: 35, prompt: "What 2008 event significantly reduced industrial production and emissions in the EU?", acceptableAnswers: ["global financial crisis", "the global financial crisis"] },
        { id: "t19p3q36", number: 36, prompt: "What alternative policy sets a fixed price per tonne of carbon dioxide?", acceptableAnswers: ["carbon tax", "carbon taxes"] },
      ],
    },
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "How carbon markets work",
      summaryTemplate: "Carbon trading allows emissions reductions to occur wherever they are cheapest, using a system of tradeable (37)______. A regulator sets an overall cap and distributes permits, which entities can buy or (38)______ depending on their own abatement costs. The EU's carbon market suffered from a persistent oversupply of permits, partly due to the 2008 financial (39)______, which lowered the carbon price. Critics warn of carbon (40)______, where production simply relocates to less regulated countries.",
      questions: [
        { id: "t19p3q37", number: 37, acceptableAnswers: ["permits"] },
        { id: "t19p3q38", number: 38, acceptableAnswers: ["sell"] },
        { id: "t19p3q39", number: 39, acceptableAnswers: ["crisis"] },
        { id: "t19p3q40", number: 40, acceptableAnswers: ["leakage"] },
      ],
    },
  ],
};

const READING_TEST_19 = { id: "rtest-19", number: 19, passages: [TEST19_P1, TEST19_P2, TEST19_P3] };

/* ============================================================
   DATA: READING TEST 20
   ============================================================ */
const TEST20_P1 = {
  id: "t20-p1",
  title: "The History of Board Games",
  topicArea: "History",
  difficulty: "Easier",
  paragraphs: [
    { label: "A", text: "Board games rank among humanity's oldest recorded forms of structured recreation, with archaeological evidence of the ancient Egyptian game Senet, involving moving pieces across a grid of thirty squares, dating back to at least 3100 BCE, discovered painted on tomb walls and included among burial goods, suggesting the game held genuine religious or symbolic significance connected to the afterlife well beyond simple casual entertainment value alone." },
    { label: "B", text: "The Royal Game of Ur, another notably ancient board game dating to around 2600 BCE and discovered by archaeologists in royal tombs in the ancient city of Ur in present-day Iraq, remained genuinely popular and actively played for well over a thousand years across the wider ancient Near East, with a detailed cuneiform tablet explaining its formal rules only being successfully deciphered by modern researchers in the twentieth century, allowing the ancient game to be accurately reconstructed and even played again after millennia of obscurity." },
    { label: "C", text: "Backgammon, one of the world's oldest board games still commonly played in something close to its original recognisable form today, is generally believed to have originated in the ancient Near East region several thousand years ago, sharing certain notable structural similarities with the earlier Royal Game of Ur, and subsequently spread widely throughout the Roman Empire and medieval Europe and Asia through established trade routes and cultural contact, gradually evolving distinct regional variants and rule differences along the way." },
    { label: "D", text: "Chess, as discussed extensively elsewhere, developed from Indian antecedents, while the game of Go, believed to have originated in ancient China potentially more than two and a half thousand years ago, represents one of the oldest board games continuously played in essentially its original, largely unchanged form, prized in East Asian cultures for its deceptively simple basic rules combined with extraordinarily deep, genuinely inexhaustible strategic complexity that continues to challenge dedicated human players and, more recently, sophisticated artificial intelligence systems alike." },
    { label: "E", text: "The nineteenth and twentieth centuries saw the rise of mass-produced commercial board games intended for a broad general consumer market, including widely popular Western titles such as Monopoly, itself derived from an earlier game called The Landlord's Game originally designed to illustrate certain economic and political ideas about land ownership and monopolistic behaviour, and Scrabble, a word-based tile game invented during the Great Depression era. These enormously commercially successful games helped firmly establish board gaming as a genuinely mainstream, widely shared cultural pastime, a popularity that has, remarkably, continued and even meaningfully grown in recent decades despite the parallel, simultaneous rise of video games and other digital entertainment alternatives." },
  ],
  questionGroups: [
    {
      type: "tfng",
      questions: [
        { id: "t20p1q1", number: 1, prompt: "Senet dates back to at least 3100 BCE.", correctAnswer: "TRUE" },
        { id: "t20p1q2", number: 2, prompt: "Senet was found only in non-religious, everyday contexts.", correctAnswer: "FALSE" },
        { id: "t20p1q3", number: 3, prompt: "The rules of the Royal Game of Ur were deciphered in the twentieth century.", correctAnswer: "TRUE" },
        { id: "t20p1q4", number: 4, prompt: "Backgammon shares structural similarities with the Royal Game of Ur.", correctAnswer: "TRUE" },
        { id: "t20p1q5", number: 5, prompt: "Go originated in ancient India.", correctAnswer: "FALSE" },
        { id: "t20p1q6", number: 6, prompt: "Monopoly was derived from an earlier game called The Landlord's Game.", correctAnswer: "TRUE" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t20p1q7", number: 7, prompt: "Senet involved moving pieces across a grid of", options: ["ten squares", "thirty squares", "sixty-four squares", "one hundred squares"], correctAnswer: "thirty squares" },
        { id: "t20p1q8", number: 8, prompt: "The Royal Game of Ur was discovered in royal tombs in", options: ["Egypt", "China", "Ur, present-day Iraq", "Greece"], correctAnswer: "Ur, present-day Iraq" },
        { id: "t20p1q9", number: 9, prompt: "Backgammon is believed to have originated in", options: ["ancient China", "the ancient Near East", "medieval Europe", "ancient Egypt"], correctAnswer: "the ancient Near East" },
        { id: "t20p1q10", number: 10, prompt: "Go is prized for its combination of simple rules and", options: ["short playing time", "extraordinarily deep strategic complexity", "colourful pieces", "religious symbolism"], correctAnswer: "extraordinarily deep strategic complexity" },
        { id: "t20p1q11", number: 11, prompt: "Scrabble is a game based on", options: ["numbers", "words and tiles", "dice rolling", "card collecting"], correctAnswer: "words and tiles" },
        { id: "t20p1q12", number: 12, prompt: "Scrabble was invented during", options: ["the Roman Empire", "the Great Depression era", "the Renaissance", "the twenty-first century"], correctAnswer: "the Great Depression era" },
        { id: "t20p1q13", number: 13, prompt: "According to the passage, board game popularity has", options: ["disappeared due to video games", "continued and even grown despite digital entertainment", "remained completely unchanged", "declined steadily since the 1980s"], correctAnswer: "continued and even grown despite digital entertainment" },
      ],
    },
  ],
};

const TEST20_P2 = {
  id: "t20-p2",
  title: "The Technology Behind Facial Recognition",
  topicArea: "Technology",
  difficulty: "Moderate",
  paragraphs: [
    { label: "A", text: "Facial recognition technology, systems capable of automatically identifying or verifying an individual's identity by analysing distinctive facial features captured in a digital photograph or video, has advanced dramatically over the past decade, driven primarily by significant improvements in machine learning techniques, particularly deep learning neural networks, combined with access to substantially larger training datasets of labelled facial images than were previously available to researchers." },
    { label: "B", text: "Contemporary facial recognition systems typically operate through several sequential processing stages: first, detecting and precisely locating a face within a broader digital image; second, carefully analysing distinctive facial geometry and features, such as the relative precise distance between the eyes or the specific shape of the jawline, to generate a unique mathematical numerical representation, sometimes informally termed a \"faceprint\"; and third, comparing this generated numerical representation against a stored reference database of previously known faceprints to identify a statistically likely match or confirm a specific claimed identity." },
    { label: "C", text: "The technology's practical accuracy has improved dramatically in controlled laboratory testing conditions, with leading contemporary systems now achieving remarkably high identification accuracy rates under favourable, well-controlled lighting and camera angle conditions. However, independent research has consistently and repeatedly documented that accuracy rates can vary considerably and meaningfully across different demographic groups, with several widely cited, methodologically rigorous studies finding measurably higher error rates for women, and for individuals with darker skin tones, compared to the systems' accuracy when applied to lighter-skinned men, raising genuine, well-documented concerns about potentially discriminatory real-world impact if such systems are deployed at scale without careful additional bias-focused testing and correction." },
    { label: "D", text: "Deployment of facial recognition technology by law enforcement agencies and various government bodies has proven particularly and persistently controversial. Proponents argue the technology can meaningfully assist in identifying legitimate criminal suspects, locating missing persons, and enhancing genuine public safety more broadly, while civil liberties advocates raise serious, well-founded concerns regarding potential mass surveillance capability, the meaningful risk of wrongful identification leading to serious real-world consequences, particularly given the documented demographic accuracy disparities discussed above, and the broader chilling effect that pervasive, normalised facial recognition surveillance could have on ordinary citizens' willingness to freely exercise their normal rights to free assembly and peaceful public protest." },
    { label: "E", text: "In response to these genuine, mounting and well-documented concerns, some jurisdictions have introduced meaningful specific regulations governing facial recognition use, ranging from outright prohibition of the technology's use by law enforcement and other government agencies in certain specific jurisdictions, to more moderate mandatory transparency and accuracy testing requirements before authorised deployment elsewhere. The genuinely appropriate ultimate balance between facial recognition's evident significant potential practical benefits and its equally significant, well-documented risks remains a matter of continued active legislative and broader public debate in many jurisdictions worldwide." },
  ],
  questionGroups: [
    {
      type: "matching_heading",
      options: [
        "Documented accuracy disparities across demographic groups",
        "How facial recognition systems process and match faces",
        "Ongoing debate over appropriate regulation",
        "A general introduction to recent technological advances",
        "Controversy surrounding government and police use",
        "The invention of the first digital camera",
        "Consumer applications of facial recognition in smartphones",
      ],
      questions: [
        { id: "t20p2q14", number: 14, prompt: "Paragraph A", correctAnswer: "iv" },
        { id: "t20p2q15", number: 15, prompt: "Paragraph B", correctAnswer: "ii" },
        { id: "t20p2q16", number: 16, prompt: "Paragraph C", correctAnswer: "i" },
        { id: "t20p2q17", number: 17, prompt: "Paragraph D", correctAnswer: "v" },
        { id: "t20p2q18", number: 18, prompt: "Paragraph E", correctAnswer: "iii" },
      ],
    },
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t20p2q19", number: 19, prompt: "Recent advances are driven by deep learning ______ and larger training datasets.", acceptableAnswers: ["neural networks"] },
        { id: "t20p2q20", number: 20, prompt: "Facial analysis generates a unique numerical representation sometimes called a ______.", acceptableAnswers: ["faceprint"] },
        { id: "t20p2q21", number: 21, prompt: "Studies have found higher error rates for women and people with darker ______.", acceptableAnswers: ["skin tones"] },
        { id: "t20p2q22", number: 22, prompt: "Proponents say the technology can help locate ______ persons.", acceptableAnswers: ["missing"] },
        { id: "t20p2q23", number: 23, prompt: "Civil liberties advocates raise concerns about potential mass ______.", acceptableAnswers: ["surveillance"] },
        { id: "t20p2q24", number: 24, prompt: "Surveillance could have a chilling effect on free ______ and protest.", acceptableAnswers: ["assembly"] },
        { id: "t20p2q25", number: 25, prompt: "Some jurisdictions have introduced outright ______ of law enforcement use.", acceptableAnswers: ["prohibition", "bans"] },
        { id: "t20p2q26", number: 26, prompt: "Other jurisdictions require mandatory transparency and ______ testing.", acceptableAnswers: ["accuracy"] },
      ],
    },
  ],
};

const TEST20_P3 = {
  id: "t20-p3",
  title: "The Sociology of Consumer Debt",
  topicArea: "Sociology",
  difficulty: "Harder",
  paragraphs: [
    { label: "A", text: "Household consumer debt, encompassing credit card balances, personal loans, and various other forms of non-mortgage borrowing, has risen substantially in many developed economies over recent decades, prompting sociologists and economists alike to examine the complex, genuinely multifaceted social and psychological factors underlying this pronounced broader trend beyond purely narrow individual financial decision-making considered in isolation from wider social context." },
    { label: "B", text: "Sociological research has identified the concept of \"conspicuous consumption,\" originally coined by economist Thorstein Veblen in the late nineteenth century to describe visible spending specifically intended to display social status, as remaining genuinely relevant to understanding certain contemporary consumer debt patterns. Social comparison processes, amplified considerably by pervasive social media exposure to others' curated, carefully selected, and often financially unrepresentative consumption patterns and lifestyles, may meaningfully encourage some individuals to take on debt specifically to help maintain a particular desired social image or perceived standard of living relative to their immediate reference social group." },
    { label: "C", text: "Structural economic factors also contribute meaningfully and substantially to rising consumer debt levels. Stagnant real wage growth for many workers, particularly pronounced in certain sectors and regions, combined with rising costs for genuinely essential goods and services such as housing, healthcare, and higher education in many countries, has left a growing number of households increasingly reliant on credit simply to adequately maintain existing living standards rather than to fund discretionary, purely optional consumption or purchases, a pattern sociologists distinguish carefully and meaningfully from debt taken on for primarily status-related or purely discretionary reasons." },
    { label: "D", text: "The marketing and financial services industries have also evolved considerably to actively encourage credit use, employing increasingly sophisticated psychological and behavioural techniques, including strategically designed reward and loyalty programmes, deliberately simplified and streamlined application processes, and targeted marketing specifically directed at demographic groups statistically identified as more likely to carry ongoing revolving debt balances, a genuinely profitable customer segment for credit providers given the substantial associated accumulated interest charges such balances reliably generate over time for the lending institution." },
    { label: "E", text: "The broader social and psychological consequences of elevated consumer debt levels extend well beyond simple, narrow direct financial strain considered alone. Researchers have documented meaningful associations between higher levels of consumer debt and measurably increased psychological stress, documented relationship strain and conflict, and, in some studied cases, broader negative impacts on physical health outcomes, suggesting that consumer debt's full genuine societal cost extends considerably beyond what conventional narrow economic measures alone would typically and adequately capture or reflect." },
  ],
  questionGroups: [
    {
      type: "ynng",
      questions: [
        { id: "t20p3q27", number: 27, prompt: "Consumer debt has risen substantially in many developed economies.", correctAnswer: "YES" },
        { id: "t20p3q28", number: 28, prompt: "Thorstein Veblen coined the term \"conspicuous consumption\" in the twentieth century.", correctAnswer: "NO" },
        { id: "t20p3q29", number: 29, prompt: "Social media may amplify social comparison processes related to spending.", correctAnswer: "YES" },
        { id: "t20p3q30", number: 30, prompt: "All consumer debt is taken on for purely status-related reasons.", correctAnswer: "NO" },
        { id: "t20p3q31", number: 31, prompt: "Financial companies have developed sophisticated techniques to encourage credit use.", correctAnswer: "YES" },
        { id: "t20p3q32", number: 32, prompt: "Consumer debt has no documented association with psychological stress.", correctAnswer: "NO" },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t20p3q33", number: 33, prompt: "Who coined the term \"conspicuous consumption\"?", acceptableAnswers: ["thorstein veblen", "veblen"] },
        { id: "t20p3q34", number: 34, prompt: "What has stagnated for many workers, contributing to rising debt reliance?", acceptableAnswers: ["real wage growth", "wage growth"] },
        { id: "t20p3q35", number: 35, prompt: "What kind of programmes do financial companies use to encourage credit use?", acceptableAnswers: ["reward and loyalty programmes", "loyalty programmes"] },
        { id: "t20p3q36", number: 36, prompt: "Besides financial strain, what health-related outcome has been linked to consumer debt?", acceptableAnswers: ["psychological stress", "physical health outcomes"] },
      ],
    },
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Why consumer debt keeps rising",
      summaryTemplate: "Consumer debt has grown substantially in many developed economies, driven by complex social and (37)______ factors. Veblen's concept of conspicuous consumption remains relevant, with social media potentially amplifying social (38)______ processes. Structural factors, including stagnant wages and rising essential costs, have also left households more reliant on (39)______. Financial companies have developed sophisticated techniques to encourage credit use, and researchers have linked high debt levels to increased psychological (40)______.",
      questions: [
        { id: "t20p3q37", number: 37, acceptableAnswers: ["psychological"] },
        { id: "t20p3q38", number: 38, acceptableAnswers: ["comparison"] },
        { id: "t20p3q39", number: 39, acceptableAnswers: ["credit"] },
        { id: "t20p3q40", number: 40, acceptableAnswers: ["stress"] },
      ],
    },
  ],
};

const READING_TEST_20 = { id: "rtest-20", number: 20, passages: [TEST20_P1, TEST20_P2, TEST20_P3] };

/* ============================================================
   DATA: READING TEST 21
   ============================================================ */
const TEST21_P1 = {
  id: "t21-p1",
  title: "The Invention of the Elevator",
  topicArea: "History",
  difficulty: "Easier",
  paragraphs: [
    { label: "A", text: "Simple mechanical lifting devices for raising goods and, less commonly, people have existed since antiquity, with ancient Roman engineers, including the famous engineer Vitruvius, describing basic hoisting mechanisms powered by human or animal muscle, or occasionally by water wheels, used primarily in construction and mining contexts rather than for regular passenger transport within buildings, which remained genuinely rare and impractical for many subsequent centuries." },
    { label: "B", text: "The critical breakthrough that eventually made passenger elevators genuinely safe and consequently widely commercially acceptable came from American inventor Elisha Otis, who in 1852 developed a safety mechanism specifically designed to automatically prevent an elevator car from falling even if its primary supporting hoist rope were to fail or break entirely. Otis dramatically and memorably demonstrated this crucial safety innovation at the 1854 New York World's Fair by deliberately having the rope supporting his own elevator platform cut while he personally stood on the platform before an astonished crowd, showcasing the safety brake mechanism's reliable, effective operation before a considerable and appropriately impressed public audience." },
    { label: "C", text: "Otis's safety innovation directly enabled the first commercial passenger elevator installation in 1857, in a New York City department store, marking the genuine beginning of elevators' rapid, transformative adoption in commercial and eventually residential buildings. This new technology subsequently proved absolutely essential to the near-simultaneous parallel development of the skyscraper, since buildings genuinely could not practically or commercially exceed roughly five or six storeys in height without a safe, reliable, and reasonably fast means of vertical transport, given that occupants would otherwise be entirely unwilling to regularly climb many flights of stairs for daily routine access." },
    { label: "D", text: "Early elevators were operated manually by dedicated human operators, who controlled the car's speed and precise position using a manually operated lever or wheel, requiring genuine skill to reliably stop the elevator car level and properly flush with each individual floor. Automatic elevators, eliminating the ongoing need for a dedicated human operator, became increasingly common and widely adopted from the 1950s onward, driven by advancing control technology and gradually shifting public comfort and familiarity with unattended automated operation." },
    { label: "E", text: "Contemporary elevator technology continues to advance further still, with modern systems increasingly incorporating sophisticated computerised destination dispatch systems that intelligently group passengers travelling to similar floors together to meaningfully improve overall building traffic efficiency, and, in the tallest contemporary skyscrapers, technically innovative dual-deck elevator cars capable of simultaneously serving two separate building floors at once, helping meaningfully address the considerable practical vertical transportation challenges inherent in efficiently moving very large numbers of people through extremely tall modern buildings." },
  ],
  questionGroups: [
    {
      type: "tfng",
      questions: [
        { id: "t21p1q1", number: 1, prompt: "Ancient Roman lifting devices were mainly used for regular passenger transport.", correctAnswer: "FALSE" },
        { id: "t21p1q2", number: 2, prompt: "Elisha Otis developed a safety mechanism to prevent elevator cars from falling.", correctAnswer: "TRUE" },
        { id: "t21p1q3", number: 3, prompt: "Otis demonstrated his safety mechanism by cutting the rope while standing on the platform.", correctAnswer: "TRUE" },
        { id: "t21p1q4", number: 4, prompt: "The first commercial passenger elevator was installed in a hospital.", correctAnswer: "FALSE" },
        { id: "t21p1q5", number: 5, prompt: "Buildings could easily exceed five or six storeys before elevators became available.", correctAnswer: "FALSE" },
        { id: "t21p1q6", number: 6, prompt: "Automatic elevators became increasingly common from the 1950s onward.", correctAnswer: "TRUE" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t21p1q7", number: 7, prompt: "Ancient Roman hoisting mechanisms were powered by", options: ["electricity", "human or animal muscle, or water wheels", "steam engines", "solar power"], correctAnswer: "human or animal muscle, or water wheels" },
        { id: "t21p1q8", number: 8, prompt: "Otis developed his safety mechanism in", options: ["1752", "1852", "1900", "1950"], correctAnswer: "1852" },
        { id: "t21p1q9", number: 9, prompt: "Otis demonstrated his invention at the", options: ["1854 New York World's Fair", "1900 Paris Exposition", "1876 Philadelphia Exhibition", "1939 World's Fair"], correctAnswer: "1854 New York World's Fair" },
        { id: "t21p1q10", number: 10, prompt: "The first commercial passenger elevator was installed in", options: ["a factory", "a New York City department store", "a government building", "a private home"], correctAnswer: "a New York City department store" },
        { id: "t21p1q11", number: 11, prompt: "Early elevators were operated by", options: ["automatic computers", "human operators using a lever or wheel", "remote control", "voice commands"], correctAnswer: "human operators using a lever or wheel" },
        { id: "t21p1q12", number: 12, prompt: "Destination dispatch systems group passengers by", options: ["their name", "floors they are travelling to", "their arrival time", "their weight"], correctAnswer: "floors they are travelling to" },
        { id: "t21p1q13", number: 13, prompt: "Dual-deck elevator cars can", options: ["carry double the weight", "serve two floors simultaneously", "travel twice as fast", "operate without cables"], correctAnswer: "serve two floors simultaneously" },
      ],
    },
  ],
};

const TEST21_P2 = {
  id: "t21-p2",
  title: "Noise Pollution and Health",
  topicArea: "Health",
  difficulty: "Moderate",
  paragraphs: [
    { label: "A", text: "Noise pollution, generally defined as unwanted or excessive sound capable of causing genuine harm to human health, wellbeing, or the natural environment, has become an increasingly widely recognised public health concern in growing urban areas, where sources such as road traffic, aircraft, construction activity, and industrial operations combine to create persistently elevated ambient sound levels affecting a very substantial proportion of the world's rapidly growing urban population." },
    { label: "B", text: "The most immediately obvious and well-established health effect of excessive noise exposure is measurable hearing damage, with prolonged exposure to sufficiently loud sounds capable of causing progressive, cumulative, and ultimately irreversible damage to the delicate sensory hair cells within the inner ear. However, research conducted over recent decades has revealed that noise pollution's genuine health impact extends considerably beyond hearing damage alone to include measurable, well-documented effects on cardiovascular health, sleep quality, and cognitive function, even at exposure levels well below those typically required to directly cause measurable hearing damage." },
    { label: "C", text: "Chronic noise exposure, particularly persistent nighttime noise disrupting normal sleep patterns, has been meaningfully linked in numerous epidemiological studies to measurably elevated stress hormone levels, increased blood pressure, and, notably, an increased longer-term risk of cardiovascular disease, including documented associations with heart attack and stroke risk. Researchers propose that chronic noise exposure may activate the body's evolved physiological stress response system, since sound has historically served as an important evolutionary warning signal, even when the specific modern source of noise, such as ordinary road traffic, poses no genuine actual physical threat whatsoever to the exposed individual." },
    { label: "D", text: "Children's cognitive development and educational performance have also been shown by careful research to be measurably affected by chronic environmental noise exposure. Multiple well-conducted studies examining schools located near busy airports or major roads have found that students attending genuinely noisier schools demonstrate, on average, measurably poorer reading comprehension and standardised test performance compared to comparable students at quieter schools, even after researchers carefully and statistically control for other relevant socioeconomic factors that might otherwise plausibly explain the observed performance difference." },
    { label: "E", text: "Addressing urban noise pollution meaningfully requires coordinated action across multiple interconnected policy areas, including stricter noise regulations and enforcement for vehicles, aircraft, and construction activity, urban planning approaches that appropriately separate noise-sensitive land uses such as schools, hospitals, and residential housing from major persistent noise sources, and building design and construction standards that incorporate genuinely effective sound insulation. Some cities have also begun experimenting with dedicated \"quiet zones\" and expanded urban green space specifically designed to provide meaningful acoustic relief for affected urban residents." },
  ],
  questionGroups: [
    {
      type: "matching_heading",
      options: [
        "How noise exposure affects children's cognitive development",
        "Policy approaches to reducing urban noise",
        "A broad introduction to noise pollution as a health concern",
        "The link between noise and cardiovascular health",
        "The most obvious and well-established health effect of noise",
        "The invention of noise-cancelling headphones",
        "International standards for permissible noise levels",
      ],
      questions: [
        { id: "t21p2q14", number: 14, prompt: "Paragraph A", correctAnswer: "iii" },
        { id: "t21p2q15", number: 15, prompt: "Paragraph B", correctAnswer: "v" },
        { id: "t21p2q16", number: 16, prompt: "Paragraph C", correctAnswer: "iv" },
        { id: "t21p2q17", number: 17, prompt: "Paragraph D", correctAnswer: "i" },
        { id: "t21p2q18", number: 18, prompt: "Paragraph E", correctAnswer: "ii" },
      ],
    },
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t21p2q19", number: 19, prompt: "Sources of urban noise include road traffic, aircraft, and ______ activity.", acceptableAnswers: ["construction"] },
        { id: "t21p2q20", number: 20, prompt: "Prolonged loud noise can damage sensory ______ within the inner ear.", acceptableAnswers: ["hair cells"] },
        { id: "t21p2q21", number: 21, prompt: "Chronic noise exposure has been linked to elevated ______ hormone levels.", acceptableAnswers: ["stress"] },
        { id: "t21p2q22", number: 22, prompt: "Nighttime noise disrupts normal ______ patterns.", acceptableAnswers: ["sleep"] },
        { id: "t21p2q23", number: 23, prompt: "Students at noisier schools show poorer reading ______ on average.", acceptableAnswers: ["comprehension"] },
        { id: "t21p2q24", number: 24, prompt: "Urban planning can separate noise-sensitive uses such as schools and ______.", acceptableAnswers: ["hospitals"] },
        { id: "t21p2q25", number: 25, prompt: "Building design can incorporate effective sound ______.", acceptableAnswers: ["insulation"] },
        { id: "t21p2q26", number: 26, prompt: "Some cities have introduced dedicated \"quiet ______\" for acoustic relief.", acceptableAnswers: ["zones"] },
      ],
    },
  ],
};

const TEST21_P3 = {
  id: "t21-p3",
  title: "The Economics of Aging Populations",
  topicArea: "Economics",
  difficulty: "Harder",
  paragraphs: [
    { label: "A", text: "Population aging, the demographic shift toward an increasing proportion of older individuals relative to the overall total population, driven by the combined effects of declining birth rates and increasing life expectancy, represents one of the most economically significant long-term structural trends confronting many developed and, increasingly, developing economies worldwide, carrying profound and far-reaching implications for labour markets, public pension systems, and healthcare provision." },
    { label: "B", text: "The most immediately apparent economic concern relates to the shifting old-age dependency ratio, the number of older, generally retired individuals relative to the working-age population of prime economically active adults. As this ratio rises, a progressively smaller relative number of working-age adults must, in aggregate, economically support a progressively larger number of retirees, through direct taxation, pension contributions, or informal family caregiving arrangements, potentially straining public finances and existing intergenerational social support arrangements if underlying systems are not proactively and appropriately adapted to this ongoing demographic shift." },
    { label: "C", text: "Public pension systems, particularly so-called pay-as-you-go systems in which current workers' ongoing contributions directly and immediately fund current retirees' benefit payments rather than being individually saved and separately invested for each contributing worker's own eventual future retirement, face genuine and mounting particular strain from population aging, since the fundamental underlying ratio of current contributing workers to current benefit-receiving retirees inevitably and mechanically deteriorates as a population ages. Policy responses under active consideration or already implemented in various countries include gradually raising the official retirement age, adjusting benefit calculation formulas, and, in some cases, transitioning at least partially toward funded pension systems in which contributions are actually invested to generate genuine future investment returns rather than simply being immediately paid out to current retirees." },
    { label: "D", text: "Labour market effects extend well beyond pension system financing alone. Some economists reasonably anticipate that population aging could measurably reduce an economy's overall long-term growth potential, since a relatively smaller working-age population share generally implies reduced aggregate labour supply, though these particular negative effects may be at least partially offset by increased labour force participation among older workers who choose to work productively for longer, by immigration of working-age individuals, and by continued productivity growth driven by technological advancement and automation that requires proportionally fewer human workers to produce a given level of overall economic output." },
    { label: "E", text: "Healthcare spending also typically rises considerably as a population ages, since older individuals generally require measurably more medical care on average, placing additional meaningful strain on public healthcare budgets and systems already under other pressures. However, some researchers usefully distinguish carefully between age itself and proximity to death as the primary genuine driver of elevated healthcare costs, noting that a disproportionately large share of an individual's total lifetime healthcare spending typically occurs during the final months of life regardless of the specific age at which death actually occurs, suggesting that population aging's true net effect on aggregate healthcare costs may be somewhat more complex and nuanced than simple age-based projections alone might naively suggest." },
  ],
  questionGroups: [
    {
      type: "matching_ending",
      options: [
        "declining birth rates and increasing life expectancy.",
        "a smaller working-age population supporting more retirees.",
        "raising retirement age and adjusting benefit formulas.",
        "reduced aggregate labour supply and growth potential.",
        "proximity to death rather than age alone.",
        "increased labour force participation among older workers.",
        "eliminating all public pension systems entirely.",
        "a rapid decline in global life expectancy.",
      ],
      questions: [
        { id: "t21p3q27", number: 27, prompt: "Population aging is driven by", correctAnswer: "declining birth rates and increasing life expectancy." },
        { id: "t21p3q28", number: 28, prompt: "The rising old-age dependency ratio means", correctAnswer: "a smaller working-age population supporting more retirees." },
        { id: "t21p3q29", number: 29, prompt: "Policy responses to pension strain include", correctAnswer: "raising retirement age and adjusting benefit formulas." },
        { id: "t21p3q30", number: 30, prompt: "Population aging could reduce economic growth through", correctAnswer: "reduced aggregate labour supply and growth potential." },
        { id: "t21p3q31", number: 31, prompt: "Negative labour market effects may be partly offset by", correctAnswer: "increased labour force participation among older workers." },
        { id: "t21p3q32", number: 32, prompt: "Some researchers argue healthcare costs are more closely linked to", correctAnswer: "proximity to death rather than age alone." },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t21p3q33", number: 33, prompt: "What ratio compares older, retired individuals to the working-age population?", acceptableAnswers: ["old-age dependency ratio", "dependency ratio"] },
        { id: "t21p3q34", number: 34, prompt: "What type of pension system uses current workers' contributions to fund current retirees?", acceptableAnswers: ["pay-as-you-go", "pay-as-you-go systems"] },
        { id: "t21p3q35", number: 35, prompt: "What could help offset reduced labour supply, besides older workers staying employed?", acceptableAnswers: ["immigration"] },
        { id: "t21p3q36", number: 36, prompt: "During what period does a large share of lifetime healthcare spending typically occur?", acceptableAnswers: ["final months of life", "the final months of life"] },
      ],
    },
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "The economics of an aging population",
      summaryTemplate: "Population aging results from declining birth rates and rising life (37)______. As the old-age dependency ratio increases, a smaller working-age population must support more (38)______, straining pension systems and public finances. Pay-as-you-go pension systems are particularly affected, prompting policy responses such as raising the retirement (39)______. Healthcare spending also tends to rise, though some researchers argue this is linked more to proximity to death than to (40)______ itself.",
      questions: [
        { id: "t21p3q37", number: 37, acceptableAnswers: ["expectancy"] },
        { id: "t21p3q38", number: 38, acceptableAnswers: ["retirees"] },
        { id: "t21p3q39", number: 39, acceptableAnswers: ["age"] },
        { id: "t21p3q40", number: 40, acceptableAnswers: ["age"] },
      ],
    },
  ],
};

const READING_TEST_21 = { id: "rtest-21", number: 21, passages: [TEST21_P1, TEST21_P2, TEST21_P3] };

/* ============================================================
   DATA: READING TEST 22
   ============================================================ */
const TEST22_P1 = {
  id: "t22-p1",
  title: "The History of Postal Systems",
  topicArea: "History",
  difficulty: "Easier",
  paragraphs: [
    { label: "A", text: "Organised systems for carrying written messages across distance date back thousands of years, with ancient Persia's Royal Road, established under King Darius I around the fifth century BCE, supporting a relay system of mounted messengers stationed at regular intervals who could reportedly carry official government messages across the vast Persian Empire considerably faster than a single rider could manage travelling the entire distance alone without rest." },
    { label: "B", text: "Ancient Rome developed a similarly extensive relay-based messaging network known as the cursus publicus, primarily serving official government and military communication needs across the empire's vast, far-flung territories, while imperial China independently developed its own extensive network of relay stations along major trade and communication routes, some of these networks reportedly capable of carrying urgent messages several hundred kilometres within a single day using successive relays of fresh mounted riders and horses." },
    { label: "C", text: "For many centuries following the decline of these ancient centralised empires, organised postal services in much of Europe remained primarily restricted to government, religious, or major commercial use rather than being genuinely available to ordinary members of the general public. The gradual emergence of regular, reliable public postal services accessible to ordinary citizens is generally associated with early modern European states, with Britain's Royal Mail, tracing its institutional origins back to the sixteenth century, becoming genuinely and reliably available for ordinary public use during the seventeenth century." },
    { label: "D", text: "The 1840 introduction of Britain's Penny Black, widely recognised as the world's first genuinely modern adhesive postage stamp, revolutionised postal systems by establishing a simple, uniform flat postage rate based on a letter's weight alone, replacing the previous, considerably more complex system in which postage was typically instead calculated based on the specific distance a given letter had to travel and, notably, was frequently paid directly by the letter's recipient rather than its original sender, a system that had proven cumbersome, confusing, and administratively inefficient for large-scale general public use." },
    { label: "E", text: "Postal systems continued to expand and modernise considerably throughout the nineteenth and twentieth centuries, incorporating railways and later aviation to dramatically speed up genuine long-distance mail delivery, while postal codes, introduced in various countries at different specific times throughout the twentieth century, considerably improved sorting efficiency as overall mail volumes grew substantially. Although traditional physical letter volumes have declined markedly in many countries in recent decades due to the rise of email and other digital communication alternatives, postal services worldwide have adapted considerably by expanding into package and parcel delivery, a segment that has grown very substantially alongside the parallel, closely related rise of online shopping and e-commerce." },
  ],
  questionGroups: [
    {
      type: "tfng",
      questions: [
        { id: "t22p1q1", number: 1, prompt: "Persia's Royal Road supported a relay system of mounted messengers.", correctAnswer: "TRUE" },
        { id: "t22p1q2", number: 2, prompt: "Rome's cursus publicus was primarily for ordinary public use.", correctAnswer: "FALSE" },
        { id: "t22p1q3", number: 3, prompt: "Regular public postal services became widely available immediately after Rome's decline.", correctAnswer: "FALSE" },
        { id: "t22p1q4", number: 4, prompt: "The Penny Black established a flat postage rate based on weight.", correctAnswer: "TRUE" },
        { id: "t22p1q5", number: 5, prompt: "Before the Penny Black, postage was usually paid by the sender.", correctAnswer: "FALSE" },
        { id: "t22p1q6", number: 6, prompt: "Postal services have expanded into package delivery as letter volumes declined.", correctAnswer: "TRUE" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t22p1q7", number: 7, prompt: "Persia's Royal Road was established under", options: ["Julius Caesar", "King Darius I", "Emperor Augustus", "Genghis Khan"], correctAnswer: "King Darius I" },
        { id: "t22p1q8", number: 8, prompt: "Rome's relay messaging network was known as the", options: ["Royal Road", "cursus publicus", "Penny Black", "Silk Road"], correctAnswer: "cursus publicus" },
        { id: "t22p1q9", number: 9, prompt: "Britain's Royal Mail traces its origins to the", options: ["fifth century BCE", "sixteenth century", "nineteenth century", "twentieth century"], correctAnswer: "sixteenth century" },
        { id: "t22p1q10", number: 10, prompt: "The Penny Black was introduced in", options: ["1740", "1840", "1900", "1940"], correctAnswer: "1840" },
        { id: "t22p1q11", number: 11, prompt: "Before the Penny Black, postage was typically calculated based on", options: ["weight alone", "distance travelled", "the sender's income", "the time of year"], correctAnswer: "distance travelled" },
        { id: "t22p1q12", number: 12, prompt: "Postal codes improved", options: ["delivery speed only", "sorting efficiency", "stamp design", "letter weight limits"], correctAnswer: "sorting efficiency" },
        { id: "t22p1q13", number: 13, prompt: "Postal services have grown their parcel delivery segment alongside the rise of", options: ["email", "online shopping", "railways", "aviation"], correctAnswer: "online shopping" },
      ],
    },
  ],
};

const TEST22_P2 = {
  id: "t22-p2",
  title: "Genetic Modification in Agriculture",
  topicArea: "Science",
  difficulty: "Moderate",
  paragraphs: [
    { label: "A", text: "Genetically modified crops, plants whose genetic material has been deliberately and precisely altered using modern laboratory biotechnology techniques rather than through traditional selective breeding methods alone, have been commercially cultivated at large scale since the mid-1990s, with modified varieties of major staple crops including soybeans, maize, and cotton now grown extensively across a very substantial proportion of global agricultural land in several major producing countries." },
    { label: "B", text: "The specific genetic modifications introduced into commercial crops have historically served several distinct practical agricultural purposes, most commonly conferring herbicide tolerance, allowing farmers to spray a specific broad-spectrum weed-killing herbicide directly across an entire field without damaging the deliberately resistant modified crop itself, and pest resistance, achieved by inserting specific genes, frequently derived from the soil bacterium Bacillus thuringiensis, that cause the modified plant to naturally produce its own protein toxic specifically to certain damaging crop-eating insect pests while remaining safe for human consumption." },
    { label: "C", text: "Proponents of genetic modification technology point to demonstrated potential benefits including measurably increased crop yields in many documented cases, reduced overall pesticide application in crops engineered for pest resistance, and the technology's potential to help develop new crop varieties specifically engineered to tolerate drought, flooding, or poor soil conditions, potentially proving increasingly valuable as farmers worldwide continue adapting agricultural practices to an increasingly unpredictable changing climate and more variable, difficult growing conditions." },
    { label: "D", text: "Critics raise a range of distinct concerns, including genuine questions about potential long-term ecological effects, such as the meaningful possibility of modified genes spreading to related wild plant populations through cross-pollination, and the well-documented evolution of herbicide-resistant \"superweeds\" in some heavily treated agricultural regions. Socioeconomic concerns have also been prominently raised, particularly regarding the market concentration and consolidation of the global commercial seed industry among a comparatively small number of large biotechnology companies, and the resulting economic implications for small-scale farmers, especially in developing countries with fewer viable alternative options and comparatively limited bargaining power." },
    { label: "E", text: "Extensive scientific research conducted over several decades has consistently found no credible, reliable evidence that currently approved genetically modified foods pose meaningfully greater health risks to human consumers than their conventionally bred non-modified counterparts, a scientific consensus position held by major international scientific and health organisations worldwide. Nonetheless, public opinion and specific national and regional regulatory approaches toward genetically modified crops continue to vary very considerably across different countries and regions, reflecting a complex, genuinely evolving mixture of underlying scientific, economic, cultural, and political considerations that extend well beyond narrow food safety questions alone." },
  ],
  questionGroups: [
    {
      type: "matching_heading",
      options: [
        "Common purposes behind genetic modifications in crops",
        "Concerns raised about ecological and economic effects",
        "A general introduction to genetically modified crops",
        "Scientific consensus on food safety and varying public opinion",
        "Potential benefits cited by supporters of the technology",
        "The discovery of DNA's structure",
        "Organic farming certification standards",
      ],
      questions: [
        { id: "t22p2q14", number: 14, prompt: "Paragraph A", correctAnswer: "iii" },
        { id: "t22p2q15", number: 15, prompt: "Paragraph B", correctAnswer: "i" },
        { id: "t22p2q16", number: 16, prompt: "Paragraph C", correctAnswer: "v" },
        { id: "t22p2q17", number: 17, prompt: "Paragraph D", correctAnswer: "ii" },
        { id: "t22p2q18", number: 18, prompt: "Paragraph E", correctAnswer: "iv" },
      ],
    },
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t22p2q19", number: 19, prompt: "Commercial GM crop cultivation began in the mid-______.", acceptableAnswers: ["1990s"] },
        { id: "t22p2q20", number: 20, prompt: "One common modification confers ______ tolerance, allowing herbicide spraying.", acceptableAnswers: ["herbicide"] },
        { id: "t22p2q21", number: 21, prompt: "Pest-resistant genes are often derived from the soil bacterium Bacillus ______.", acceptableAnswers: ["thuringiensis"] },
        { id: "t22p2q22", number: 22, prompt: "Some GM crops are engineered to tolerate drought, flooding, or poor ______ conditions.", acceptableAnswers: ["soil"] },
        { id: "t22p2q23", number: 23, prompt: "Critics note the evolution of herbicide-resistant \"______\" in some regions.", acceptableAnswers: ["superweeds"] },
        { id: "t22p2q24", number: 24, prompt: "Concerns exist about market ______ among a small number of biotechnology companies.", acceptableAnswers: ["concentration"] },
        { id: "t22p2q25", number: 25, prompt: "Research has found no credible evidence of greater ______ risks from approved GM foods.", acceptableAnswers: ["health"] },
        { id: "t22p2q26", number: 26, prompt: "Regulatory approaches to GM crops vary considerably across different ______.", acceptableAnswers: ["countries", "regions"] },
      ],
    },
  ],
};

const TEST22_P3 = {
  id: "t22-p3",
  title: "The Psychology of Implicit Bias",
  topicArea: "Psychology",
  difficulty: "Harder",
  paragraphs: [
    { label: "A", text: "Implicit bias refers to unconscious attitudes or stereotypes that can measurably influence an individual's understanding, actions, and decisions without that individual's conscious awareness or, notably, even in direct contradiction to their own genuinely and sincerely held explicit, consciously endorsed beliefs and values, a phenomenon that has become an increasingly prominent and influential area of study within contemporary social psychology research over recent decades." },
    { label: "B", text: "The Implicit Association Test, developed by psychologists in the late 1990s, represents the most widely used and recognised research tool for measuring implicit bias, working by measuring the relative speed at which research participants can correctly categorise words or images when specific paired concepts, such as particular racial or gender categories combined with either positive or negative words, are cognitively congruent or incongruent with each other in the test's underlying design, with faster response times for congruent pairings interpreted as indicating a stronger implicit unconscious association between the two paired concepts." },
    { label: "C", text: "Research employing the Implicit Association Test and various other related methodologies has documented widespread implicit biases across many different social and demographic categories, including race, gender, age, and physical disability status, with these measured implicit associations found in numerous documented studies to meaningfully predict certain measurable real-world behaviours, including, in some well-designed studies, hiring and promotion decisions, judicial sentencing outcome disparities, and specific clinical medical treatment decisions, even after researchers carefully and statistically control for other relevant confounding explanatory factors." },
    { label: "D", text: "The precise relationship between measured implicit bias and actual observable discriminatory behaviour remains, however, a genuinely and actively contested area of ongoing scientific research and debate. Some researchers have raised legitimate methodological concerns regarding the Implicit Association Test's test-retest reliability, the consistency of an individual's measured scores across repeated separate testing occasions, and have questioned whether the test's underlying measured construct genuinely and reliably predicts individual-level behaviour as robustly and consistently as earlier influential research had originally suggested and claimed." },
    { label: "E", text: "Despite these genuine ongoing methodological debates and ongoing scientific refinements, the broader underlying concept of implicit bias has meaningfully influenced organisational diversity training programmes, judicial and legal training initiatives, and broader public policy discussions regarding structural and systemic discrimination. Critics of current widespread implicit bias training programmes argue that existing available evidence for such training's genuine practical effectiveness in durably and meaningfully changing actual long-term behaviour remains notably limited, suggesting that raising simple individual awareness of implicit bias alone, absent additional structural or systemic organisational changes, may prove insufficient by itself to meaningfully and reliably reduce real-world discriminatory outcomes in practice." },
  ],
  questionGroups: [
    {
      type: "ynng",
      questions: [
        { id: "t22p3q27", number: 27, prompt: "Implicit bias can influence behaviour even when it contradicts a person's stated beliefs.", correctAnswer: "YES" },
        { id: "t22p3q28", number: 28, prompt: "The Implicit Association Test was developed in the 1980s.", correctAnswer: "NO" },
        { id: "t22p3q29", number: 29, prompt: "Research has found implicit bias may relate to real-world decisions like hiring.", correctAnswer: "YES" },
        { id: "t22p3q30", number: 30, prompt: "All researchers agree the Implicit Association Test is perfectly reliable.", correctAnswer: "NO" },
        { id: "t22p3q31", number: 31, prompt: "Implicit bias training programmes have definitively proven highly effective at changing behaviour.", correctAnswer: "NO" },
        { id: "t22p3q32", number: 32, prompt: "The concept of implicit bias has influenced organisational training programmes.", correctAnswer: "YES" },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t22p3q33", number: 33, prompt: "What is the most widely used tool for measuring implicit bias?", acceptableAnswers: ["implicit association test", "the implicit association test"] },
        { id: "t22p3q34", number: 34, prompt: "What does the test measure to infer implicit associations?", acceptableAnswers: ["response times", "speed", "relative speed"] },
        { id: "t22p3q35", number: 35, prompt: "What methodological issue concerns the consistency of scores across repeated testing?", acceptableAnswers: ["test-retest reliability", "reliability"] },
        { id: "t22p3q36", number: 36, prompt: "What do critics say may be insufficient alone to reduce discriminatory outcomes?", acceptableAnswers: ["raising awareness", "individual awareness"] },
      ],
    },
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Understanding implicit bias",
      summaryTemplate: "Implicit bias refers to unconscious attitudes that can influence behaviour without conscious (37)______. The Implicit Association Test measures this by comparing response (38)______ for congruent and incongruent word or image pairings. Studies have linked implicit bias to real-world outcomes such as hiring decisions, though the precise relationship with actual discriminatory (39)______ remains debated. Critics argue that awareness training alone may not be sufficient without broader structural (40)______.",
      questions: [
        { id: "t22p3q37", number: 37, acceptableAnswers: ["awareness"] },
        { id: "t22p3q38", number: 38, acceptableAnswers: ["times", "speed"] },
        { id: "t22p3q39", number: 39, acceptableAnswers: ["behaviour", "behavior"] },
        { id: "t22p3q40", number: 40, acceptableAnswers: ["changes"] },
      ],
    },
  ],
};

const READING_TEST_22 = { id: "rtest-22", number: 22, passages: [TEST22_P1, TEST22_P2, TEST22_P3] };

/* ============================================================
   DATA: READING TEST 23
   ============================================================ */
const TEST23_P1 = {
  id: "t23-p1",
  title: "The Invention of Spectacles",
  topicArea: "History",
  difficulty: "Easier",
  paragraphs: [
    { label: "A", text: "The precise origin of eyeglasses remains somewhat historically uncertain, but most historians of technology generally agree that the first genuinely wearable spectacles, incorporating convex lenses mounted in a simple frame designed to rest directly on the wearer's nose, emerged in northern Italy sometime around the late thirteenth century, developed by craftsmen working with the glass-making expertise for which the region, and Venice in particular, had already become genuinely renowned." },
    { label: "B", text: "Early spectacles were exclusively designed to correct presbyopia, the common age-related farsightedness that makes reading and other close-up focused work increasingly difficult for most people as they age, since suitable optical technology and understanding for correcting other, different vision problems such as myopia, or nearsightedness, would not be adequately developed for a further considerable period, several additional centuries. These early spectacles were also, notably, extremely expensive and consequently genuinely accessible only to comparatively wealthy individuals, particularly scholars, monks, and others whose occupations specifically required extensive close reading or detailed work." },
    { label: "C", text: "The invention of movable-type printing in the mid-fifteenth century dramatically and directly increased overall demand for spectacles, as considerably wider general literacy and correspondingly increased reading activity created a substantially larger potential market genuinely requiring vision correction assistance to comfortably read the growing volume of newly available printed material. This rapidly growing demand, in turn, helped meaningfully drive down production costs and steadily improve manufacturing techniques over time, gradually making spectacles more widely available and affordable to a broader segment of the general population beyond only the wealthiest individuals." },
    { label: "D", text: "Benjamin Franklin is widely credited with inventing bifocal lenses around 1784, ingeniously combining two distinct lens prescriptions within a single spectacle lens to simultaneously correct both distance and close-up near vision without requiring the wearer to inconveniently switch between two entirely separate pairs of glasses throughout the day. Franklin reportedly developed this practical innovation primarily to address his own personal frustration with needing to frequently and inconveniently switch between separate distance and reading glasses during ordinary daily activities." },
    { label: "E", text: "Contemporary eyewear technology has continued to advance considerably further, incorporating increasingly lightweight and durable frame materials, progressive lenses that provide smoothly and gradually varying, seamless correction across an entire continuous range of viewing distances rather than the older technology's distinct, visible optical zones, and specialised coatings that measurably reduce glare or filter specific wavelengths of potentially harmful light. Despite the parallel, more recent rise of alternative vision correction technologies such as contact lenses and various forms of corrective refractive surgery, traditional eyeglasses remain by far the single most common and widely used method of vision correction worldwide." },
  ],
  questionGroups: [
    {
      type: "tfng",
      questions: [
        { id: "t23p1q1", number: 1, prompt: "The first wearable spectacles are believed to have emerged in northern Italy.", correctAnswer: "TRUE" },
        { id: "t23p1q2", number: 2, prompt: "Early spectacles could correct both presbyopia and myopia equally well.", correctAnswer: "FALSE" },
        { id: "t23p1q3", number: 3, prompt: "Early spectacles were affordable to most ordinary people.", correctAnswer: "FALSE" },
        { id: "t23p1q4", number: 4, prompt: "The invention of movable-type printing increased demand for spectacles.", correctAnswer: "TRUE" },
        { id: "t23p1q5", number: 5, prompt: "Benjamin Franklin is credited with inventing bifocal lenses.", correctAnswer: "TRUE" },
        { id: "t23p1q6", number: 6, prompt: "Eyeglasses have been completely replaced by contact lenses today.", correctAnswer: "FALSE" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t23p1q7", number: 7, prompt: "The first wearable spectacles emerged around", options: ["the eleventh century", "the late thirteenth century", "the sixteenth century", "the eighteenth century"], correctAnswer: "the late thirteenth century" },
        { id: "t23p1q8", number: 8, prompt: "Early spectacles were designed to correct", options: ["myopia", "presbyopia", "colour blindness", "astigmatism"], correctAnswer: "presbyopia" },
        { id: "t23p1q9", number: 9, prompt: "Early spectacles were mainly used by", options: ["farmers", "scholars, monks, and others doing close reading work", "soldiers", "children"], correctAnswer: "scholars, monks, and others doing close reading work" },
        { id: "t23p1q10", number: 10, prompt: "Movable-type printing was invented in the", options: ["thirteenth century", "mid-fifteenth century", "seventeenth century", "nineteenth century"], correctAnswer: "mid-fifteenth century" },
        { id: "t23p1q11", number: 11, prompt: "Franklin developed bifocals around", options: ["1684", "1784", "1884", "1984"], correctAnswer: "1784" },
        { id: "t23p1q12", number: 12, prompt: "Bifocals allowed wearers to correct both distance and near vision", options: ["using two separate pairs of glasses", "within a single lens", "using contact lenses", "through surgery"], correctAnswer: "within a single lens" },
        { id: "t23p1q13", number: 13, prompt: "Progressive lenses provide correction that", options: ["has distinct visible zones", "varies smoothly and seamlessly", "only works for reading", "requires frequent replacement"], correctAnswer: "varies smoothly and seamlessly" },
      ],
    },
  ],
};

const TEST23_P2 = {
  id: "t23-p2",
  title: "Light Pollution and Astronomy",
  topicArea: "Environment",
  difficulty: "Moderate",
  paragraphs: [
    { label: "A", text: "Light pollution, the excessive, misdirected, or otherwise obtrusive artificial light produced by extensive human activity, has increased dramatically in both extent and intensity over recent decades as urban areas have expanded and outdoor artificial lighting has become considerably more widespread, affordable, and prevalent, with satellite measurements indicating that a very substantial majority of the world's population, and an even higher proportion in heavily developed regions, now lives under measurably light-polluted night skies." },
    { label: "B", text: "For professional astronomers, light pollution represents a genuinely serious and mounting practical challenge, since scattered artificial light considerably reduces the contrast between faint, dim celestial objects and the surrounding background night sky, making genuinely accurate astronomical observation and measurement considerably more difficult and, for the very faintest objects, sometimes effectively impossible using ground-based telescopes located anywhere near significant sources of artificial illumination. This particular challenge has substantially driven the construction of major modern professional observatories in increasingly remote locations specifically selected for their exceptionally and reliably dark night skies, including high-altitude sites in Chile's Atacama Desert and Hawaii's Mauna Kea." },
    { label: "C", text: "Light pollution's effects extend well beyond professional astronomy and simple stargazing enjoyment alone. Research has documented meaningful, measurable effects on numerous nocturnal and even some diurnal wildlife species, including disruption to bird migration patterns, since many migratory bird species navigate at least partly using stars and can become genuinely disoriented and confused by bright artificial urban lighting, and documented interference with sea turtle hatchlings' natural instinctive orientation toward the ocean, which relies importantly on their instinctive tendency to move toward the brightest available visible horizon, historically reliably the ocean itself reflecting ambient starlight and moonlight, but increasingly and problematically now often artificial coastal lighting instead in developed coastal areas." },
    { label: "D", text: "Human health may also be measurably affected by excessive light pollution, with some research suggesting that exposure to artificial light at night can disrupt the body's natural circadian rhythm and melatonin production, a hormone importantly involved in regulating healthy sleep patterns, potentially contributing to sleep disturbances and other broader associated health effects, although researchers note that the specific practical significance of ambient outdoor light pollution, as opposed to direct indoor artificial light exposure from screens and household lighting, for these particular health effects remains a genuinely and actively ongoing area of scientific investigation and research." },
    { label: "E", text: "Unlike many other environmental pollution problems, light pollution is, encouragingly, comparatively straightforward and rapidly reversible through relatively simple, practical, and often surprisingly cost-effective measures, including using properly shielded outdoor light fixtures that direct light specifically downward toward where it is actually needed rather than wastefully upward or sideways into the surrounding sky, adopting appropriately warmer light colour temperatures that scientific research suggests cause measurably less ecological and wildlife disruption, and simply reducing unnecessary outdoor lighting during typical late-night hours when it serves comparatively little genuine practical purpose. Various \"dark sky\" advocacy initiatives and movements have successfully promoted these types of practical measures in numerous communities worldwide, in some documented cases achieving measurably significant improvements in local night sky darkness and quality within a comparatively short implementation timeframe." },
  ],
  questionGroups: [
    {
      type: "matching_heading",
      options: [
        "Practical and reversible solutions to light pollution",
        "Effects on wildlife behaviour and navigation",
        "A general introduction to the growth of light pollution",
        "Possible human health effects of night-time light exposure",
        "Challenges light pollution poses for astronomers",
        "The invention of the electric streetlamp",
        "Comparing light pollution levels across continents",
      ],
      questions: [
        { id: "t23p2q14", number: 14, prompt: "Paragraph A", correctAnswer: "iii" },
        { id: "t23p2q15", number: 15, prompt: "Paragraph B", correctAnswer: "v" },
        { id: "t23p2q16", number: 16, prompt: "Paragraph C", correctAnswer: "ii" },
        { id: "t23p2q17", number: 17, prompt: "Paragraph D", correctAnswer: "iv" },
        { id: "t23p2q18", number: 18, prompt: "Paragraph E", correctAnswer: "i" },
      ],
    },
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t23p2q19", number: 19, prompt: "Light pollution reduces the ______ between faint objects and the night sky.", acceptableAnswers: ["contrast"] },
        { id: "t23p2q20", number: 20, prompt: "Major observatories are now built in remote sites like Chile's Atacama ______.", acceptableAnswers: ["desert"] },
        { id: "t23p2q21", number: 21, prompt: "Bright lighting can disrupt bird ______ patterns that rely partly on stars.", acceptableAnswers: ["migration"] },
        { id: "t23p2q22", number: 22, prompt: "Sea turtle hatchlings can be disoriented by artificial coastal ______.", acceptableAnswers: ["lighting"] },
        { id: "t23p2q23", number: 23, prompt: "Artificial light at night can disrupt circadian rhythm and ______ production.", acceptableAnswers: ["melatonin"] },
        { id: "t23p2q24", number: 24, prompt: "Properly ______ outdoor fixtures direct light downward rather than into the sky.", acceptableAnswers: ["shielded"] },
        { id: "t23p2q25", number: 25, prompt: "Warmer light colour ______ cause less ecological disruption.", acceptableAnswers: ["temperatures"] },
        { id: "t23p2q26", number: 26, prompt: "\"Dark sky\" initiatives have achieved improvements in night sky ______.", acceptableAnswers: ["darkness", "quality"] },
      ],
    },
  ],
};

const TEST23_P3 = {
  id: "t23-p3",
  title: "The Philosophy of Personal Identity Over Time",
  topicArea: "Philosophy",
  difficulty: "Harder",
  paragraphs: [
    { label: "A", text: "The philosophical problem of personal identity over time asks what, precisely, makes a person at one point in their life genuinely the same continuous individual as a person existing at some earlier or later point in time, despite the reality that virtually every one of their specific physical, psychological, and even fundamental character traits may have changed very considerably, and in some cases almost entirely, over the intervening years between those two points." },
    { label: "B", text: "One influential traditional philosophical approach, psychological continuity theory, most closely associated historically with philosopher John Locke, locates the essential basis of genuine personal identity in continuous overlapping chains of individual memory and other connected psychological states, such as enduring personal beliefs, characteristic desires, and stable underlying personality traits, rather than in any specific persisting physical substance such as an unchanging body or a metaphysical soul. On this particular view, a person existing today is genuinely identical to a person existing at some earlier time specifically because of the continuous, overlapping psychological connections meaningfully linking them together across the intervening period, even though many, or even eventually all, of their specific individual memories may gradually and naturally change entirely over a sufficiently long period of time." },
    { label: "C", text: "Critics of psychological continuity theory have raised several genuinely challenging philosophical objections, including cases involving severe memory loss or significant progressive dementia, in which meaningful and robust psychological continuity appears to become genuinely and severely compromised or even effectively absent, yet most people's strong ordinary intuition nonetheless persists that the affected individual genuinely remains, in some deep and meaningful sense, fundamentally the same underlying person throughout, suggesting that psychological continuity alone may not adequately or completely capture everything that ordinarily matters to us about genuine personal identity over time." },
    { label: "D", text: "An alternative philosophical approach, biological or animalist theory, instead locates personal identity in the simple continuity of a single persisting living biological organism, arguing that a person is, at bottom, fundamentally identical to a particular living human animal, and that this specific biological organism persists reliably through significant psychological change in a way that a purely psychologically defined 'person' arguably might not on the earlier competing theory. This particular approach, however, faces its own distinct set of challenging philosophical difficulties, including genuinely puzzling thought-experiment cases involving hypothetical brain transplantation, in which our strong ordinary intuitions about where personal identity ultimately resides can seem to notably and interestingly diverge from strict biological organism continuity." },
    { label: "E", text: "These seemingly abstract philosophical debates carry genuine and significant practical implications extending well beyond purely academic philosophical interest, bearing directly on genuinely difficult real-world questions including the moral and legal status of individuals with severe dementia, appropriate criteria for determining brain death, and the underlying philosophical coherence and justification of holding a person morally and legally responsible today for actions committed by, in some meaningful sense, a rather different earlier version of themselves many years previously, questions that continue to meaningfully inform contemporary bioethics, and criminal and civil legal theory and practice." },
  ],
  questionGroups: [
    {
      type: "ynng",
      questions: [
        { id: "t23p3q27", number: 27, prompt: "The passage claims that a person's traits typically remain entirely unchanged over time.", correctAnswer: "NO" },
        { id: "t23p3q28", number: 28, prompt: "Psychological continuity theory is most closely associated with John Locke.", correctAnswer: "YES" },
        { id: "t23p3q29", number: 29, prompt: "Psychological continuity theory has faced no philosophical objections.", correctAnswer: "NO" },
        { id: "t23p3q30", number: 30, prompt: "Cases of severe dementia are used to challenge psychological continuity theory.", correctAnswer: "YES" },
        { id: "t23p3q31", number: 31, prompt: "Biological theory faces no challenges from thought experiments about brain transplantation.", correctAnswer: "NO" },
        { id: "t23p3q32", number: 32, prompt: "These philosophical debates have relevance to bioethics and legal theory.", correctAnswer: "YES" },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t23p3q33", number: 33, prompt: "Which philosopher is most closely associated with psychological continuity theory?", acceptableAnswers: ["john locke", "locke"] },
        { id: "t23p3q34", number: 34, prompt: "What alternative theory locates identity in a persisting biological organism?", acceptableAnswers: ["biological theory", "animalist theory", "biological or animalist theory"] },
        { id: "t23p3q35", number: 35, prompt: "What kind of thought experiment challenges biological/animalist theory?", acceptableAnswers: ["brain transplantation", "brain transplant"] },
        { id: "t23p3q36", number: 36, prompt: "What legal criteria question is mentioned as relevant to these debates?", acceptableAnswers: ["brain death", "criteria for brain death"] },
      ],
    },
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "What makes you the same person over time?",
      summaryTemplate: "The problem of personal identity asks what makes a person the same individual over (37)______, despite significant change. Psychological continuity theory, associated with John Locke, locates identity in overlapping chains of (38)______ and other psychological states. Critics point to cases of severe dementia as a challenge to this view. An alternative, biological theory, locates identity in a persisting living (39)______. These debates have real practical relevance to bioethics and legal (40)______.",
      questions: [
        { id: "t23p3q37", number: 37, acceptableAnswers: ["time"] },
        { id: "t23p3q38", number: 38, acceptableAnswers: ["memory"] },
        { id: "t23p3q39", number: 39, acceptableAnswers: ["organism"] },
        { id: "t23p3q40", number: 40, acceptableAnswers: ["theory", "practice"] },
      ],
    },
  ],
};

const READING_TEST_23 = { id: "rtest-23", number: 23, passages: [TEST23_P1, TEST23_P2, TEST23_P3] };

/* ============================================================
   DATA: READING TEST 24
   ============================================================ */
const TEST24_P1 = {
  id: "t24-p1",
  title: "The History of the Compass",
  topicArea: "History",
  difficulty: "Easier",
  paragraphs: [
    { label: "A", text: "The magnetic compass, one of the most practically significant navigational instruments in human history, is generally believed to have first been developed in China, with early Chinese texts dating from around the second century BCE describing lodestone, a naturally magnetic mineral, being used in early divination practices before its considerably more practically significant navigational properties were fully recognised and deliberately exploited some centuries later." },
    { label: "B", text: "By around the eleventh century CE, Chinese navigators and sailors had begun using magnetised needles floating in water-filled bowls for genuine practical maritime navigation, a meaningful and significant improvement over relying solely on less reliable, weather-dependent celestial navigation using visible stars, which naturally proved of very limited practical use during cloudy conditions or in daylight hours when relevant guiding stars were simply not visible in the sky at all." },
    { label: "C", text: "Knowledge and use of the magnetic compass gradually spread westward along established trade routes, reaching the Islamic world and, by around the twelfth century, Europe, where European navigators and shipbuilders further refined the basic underlying design, eventually mounting the magnetised needle on a fixed central pivot point within a graduated, marked compass card showing standard cardinal directions, an improved design considerably more stable, precise, and genuinely practical for regular use aboard a moving, rolling ship at sea than the earlier floating-needle design." },
    { label: "D", text: "The compass's practical availability and increasing general reliability directly and substantially contributed to the broader European Age of Exploration beginning in the fifteenth century, enabling considerably more ambitious, longer, and more confident open-ocean voyages considerably farther from familiar coastlines than earlier sailors relying primarily on landmark-based coastal navigation alone would have reasonably or safely dared to attempt without such reliable directional guidance available to them at all times, regardless of weather or visibility conditions." },
    { label: "E", text: "Although satellite-based global positioning systems have now largely superseded the magnetic compass for most modern professional maritime and aviation navigation purposes, magnetic compasses remain widely valued and genuinely useful as an important, reliable backup navigational method, since they require no external electrical power source or satellite signal reception whatsoever to function reliably, a genuinely valuable and important practical property in various emergency situations where more sophisticated modern electronic navigation systems might otherwise fail or become entirely unavailable to the navigator." },
  ],
  questionGroups: [
    {
      type: "tfng",
      questions: [
        { id: "t24p1q1", number: 1, prompt: "The compass is generally believed to have first been developed in China.", correctAnswer: "TRUE" },
        { id: "t24p1q2", number: 2, prompt: "Lodestone was initially used mainly for divination rather than navigation.", correctAnswer: "TRUE" },
        { id: "t24p1q3", number: 3, prompt: "Celestial navigation using stars worked equally well in all weather conditions.", correctAnswer: "FALSE" },
        { id: "t24p1q4", number: 4, prompt: "The compass reached Europe before it reached the Islamic world.", correctAnswer: "FALSE" },
        { id: "t24p1q5", number: 5, prompt: "The compass helped enable Europe's Age of Exploration.", correctAnswer: "TRUE" },
        { id: "t24p1q6", number: 6, prompt: "GPS has completely eliminated any remaining practical use for magnetic compasses.", correctAnswer: "FALSE" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t24p1q7", number: 7, prompt: "Early Chinese texts describing lodestone date from around", options: ["the second century BCE", "the eleventh century CE", "the fifteenth century CE", "the twentieth century CE"], correctAnswer: "the second century BCE" },
        { id: "t24p1q8", number: 8, prompt: "By the eleventh century, Chinese sailors used magnetised needles floating in", options: ["sand", "water-filled bowls", "oil", "glass tubes"], correctAnswer: "water-filled bowls" },
        { id: "t24p1q9", number: 9, prompt: "European navigators improved the compass by mounting the needle on a", options: ["floating cork", "fixed central pivot", "wooden frame", "metal ring"], correctAnswer: "fixed central pivot" },
        { id: "t24p1q10", number: 10, prompt: "The compass contributed to the European Age of Exploration beginning in the", options: ["twelfth century", "fifteenth century", "eighteenth century", "twentieth century"], correctAnswer: "fifteenth century" },
        { id: "t24p1q11", number: 11, prompt: "The compass allowed sailors to travel", options: ["only along coastlines", "farther from familiar coastlines", "only in daylight", "only in clear weather"], correctAnswer: "farther from familiar coastlines" },
        { id: "t24p1q12", number: 12, prompt: "Magnetic compasses remain useful today mainly as", options: ["the primary navigation tool", "a reliable backup method", "decorative items", "training tools only"], correctAnswer: "a reliable backup method" },
        { id: "t24p1q13", number: 13, prompt: "A key advantage of magnetic compasses is that they require no", options: ["maintenance", "external power or satellite signal", "training to use", "physical materials"], correctAnswer: "external power or satellite signal" },
      ],
    },
  ],
};

const TEST24_P2 = {
  id: "t24-p2",
  title: "Biodegradable Plastics Development",
  topicArea: "Technology",
  difficulty: "Moderate",
  paragraphs: [
    { label: "A", text: "Conventional plastics, derived predominantly from fossil fuel feedstocks and engineered specifically for durability and long-term resistance to environmental degradation, can persist essentially intact in the natural environment for many decades or even centuries, a genuinely desirable property for many practical product applications but an increasingly serious and well-documented environmental liability once such durable plastic products are eventually discarded as waste at the end of their useful working life." },
    { label: "B", text: "Biodegradable plastics, designed specifically to be broken down by naturally occurring microorganisms into simpler, environmentally benign compounds such as water, carbon dioxide, and biomass under appropriate environmental conditions, have consequently emerged as one potential, partial response to this mounting environmental concern. These specialised materials are typically manufactured either from renewable plant-based feedstocks, such as corn starch or sugarcane, or, in some other cases, from conventional petroleum-based sources specifically engineered and chemically modified to be more readily biodegradable than standard conventional plastic formulations." },
    { label: "C", text: "A genuinely important but frequently and widely misunderstood practical distinction exists between plastics that are biodegradable in principle and those that are, more specifically, industrially compostable in practice. Many currently commercially available biodegradable plastics require the specific elevated temperatures, controlled humidity levels, and particular resident microbial populations reliably found only in specialised industrial composting facilities to actually and fully break down within any reasonably practical or useful timeframe, meaning that such compostable plastic materials may persist for a very considerable time, behaving essentially identically to conventional non-biodegradable plastic, if instead sent to an ordinary landfill or, worse, if inappropriately discarded directly into the natural environment lacking these very specific required industrial composting conditions." },
    { label: "D", text: "This particular practical distinction has meaningfully contributed to considerable ongoing consumer confusion and, in some documented cases, has arguably undermined the genuine environmental benefits that biodegradable plastic products might otherwise more fully deliver in practice. Clear, accurate, and genuinely informative product labelling indicating specific, precise required disposal conditions, combined with adequate and genuinely accessible industrial composting infrastructure actually available to ordinary consumers, are consequently both considered by researchers and policy experts alike to be genuinely essential prerequisites for biodegradable plastics to reliably achieve their full intended environmental benefit in practice, rather than simply and misleadingly shifting consumer perception of environmental responsibility without delivering genuinely commensurate real-world environmental benefit." },
    { label: "E", text: "Researchers continue to actively develop improved biodegradable plastic formulations capable of breaking down effectively under a wider, more genuinely practical range of real-world environmental conditions, including, notably, in ordinary marine environments, given the well-documented, serious, and growing problem of plastic pollution specifically in the world's oceans. Despite this genuinely meaningful and encouraging ongoing progress, biodegradable plastics are generally and realistically considered by most researchers to represent one useful complementary tool among several rather than a single, complete, comprehensive solution to plastic pollution, with reducing overall unnecessary plastic consumption and substantially improving general waste management infrastructure worldwide also considered genuinely essential complementary components of any adequately comprehensive, realistic overall solution." },
  ],
  questionGroups: [
    {
      type: "matching_heading",
      options: [
        "The difference between biodegradable and compostable claims",
        "Ongoing research to improve biodegradation in more conditions",
        "The environmental drawback of conventional durable plastics",
        "What biodegradable plastics are and how they are made",
        "Why clear labelling and infrastructure matter for real benefits",
        "The invention of the first synthetic plastic",
        "Government bans on single-use plastic bags",
      ],
      questions: [
        { id: "t24p2q14", number: 14, prompt: "Paragraph A", correctAnswer: "iii" },
        { id: "t24p2q15", number: 15, prompt: "Paragraph B", correctAnswer: "iv" },
        { id: "t24p2q16", number: 16, prompt: "Paragraph C", correctAnswer: "i" },
        { id: "t24p2q17", number: 17, prompt: "Paragraph D", correctAnswer: "v" },
        { id: "t24p2q18", number: 18, prompt: "Paragraph E", correctAnswer: "ii" },
      ],
    },
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t24p2q19", number: 19, prompt: "Conventional plastics are derived predominantly from ______ feedstocks.", acceptableAnswers: ["fossil fuel"] },
        { id: "t24p2q20", number: 20, prompt: "Biodegradable plastics can be made from renewable sources such as corn ______.", acceptableAnswers: ["starch"] },
        { id: "t24p2q21", number: 21, prompt: "Many biodegradable plastics require conditions found in industrial ______ facilities.", acceptableAnswers: ["composting"] },
        { id: "t24p2q22", number: 22, prompt: "Without proper conditions, compostable plastics can behave like conventional plastic in a ______.", acceptableAnswers: ["landfill"] },
        { id: "t24p2q23", number: 23, prompt: "Clear product ______ is considered essential for biodegradable plastics to work as intended.", acceptableAnswers: ["labelling"] },
        { id: "t24p2q24", number: 24, prompt: "Researchers are working to improve biodegradation in ______ environments.", acceptableAnswers: ["marine"] },
        { id: "t24p2q25", number: 25, prompt: "Biodegradable plastics are considered one tool rather than a complete ______.", acceptableAnswers: ["solution"] },
        { id: "t24p2q26", number: 26, prompt: "Reducing plastic ______ is also considered essential to solving the problem.", acceptableAnswers: ["consumption"] },
      ],
    },
  ],
};

const TEST24_P3 = {
  id: "t24-p3",
  title: "The Ethics of Autonomous Weapons",
  topicArea: "Ethics",
  difficulty: "Harder",
  paragraphs: [
    { label: "A", text: "Autonomous weapons systems, broadly defined as weapons capable of independently selecting and engaging specific targets without direct, real-time human control or authorisation over each individual use of force, represent an emerging and rapidly advancing area of military technology that has prompted urgent, genuinely serious ethical, legal, and strategic debate among policymakers, military planners, ethicists, and international humanitarian law experts alike." },
    { label: "B", text: "Proponents of continued autonomous weapons development argue that such systems could, in principle, reduce risk to friendly military personnel by removing human soldiers from direct physical danger in certain combat situations, and could potentially process complex battlefield information and correspondingly react considerably faster than any human operator reasonably could, potentially proving genuinely decisive in certain fast-moving defensive combat scenarios, such as reliably intercepting incoming missiles or drone swarms, where the available decision-making timeframe may be measured in mere fractions of a single second." },
    { label: "C", text: "Critics raise several distinct and serious categories of ethical objection. A prominent recurring concern involves whether autonomous weapons systems can reliably and consistently satisfy fundamental, well-established principles of international humanitarian law, including the crucial principle of distinction, requiring combatants to reliably distinguish between legitimate military targets and protected civilians, and the closely related principle of proportionality, requiring that any anticipated military advantage gained genuinely and reasonably justifies the associated risk of civilian harm, judgments that arguably require genuinely nuanced contextual understanding and situational judgement that current artificial intelligence technology may not yet reliably and consistently possess in the full range of complex, unpredictable real-world combat scenarios." },
    { label: "D", text: "A further significant and much-discussed concern involves what has been termed the \"accountability gap\": when an autonomous weapon system makes a fundamentally flawed targeting decision resulting in unlawful civilian harm, meaningfully determining moral and legal responsibility becomes considerably more genuinely complex than in traditional cases involving direct human decision-making, since responsibility could, in principle, plausibly be distributed among the system's original programmers, its military commanding officers, or the weapon's manufacturer, potentially diffusing meaningful individual accountability in ways that some critics argue could undermine established international humanitarian law's fundamental underlying deterrent function and moral coherence." },
    { label: "E", text: "International diplomatic efforts to establish binding, legally enforceable regulations specifically governing autonomous weapons have, thus far, achieved only genuinely limited concrete practical success, with meaningful, substantive disagreement persisting among various nations regarding both the most appropriate precise regulatory approach and, more fundamentally still, the exact appropriate scope of any proposed restrictions, including genuinely difficult, actively contested questions regarding precisely how much and what specific type of meaningful human control should reasonably be required over a weapon system for it to be considered genuinely ethically acceptable and legally compliant under existing or proposed future international humanitarian law frameworks." },
  ],
  questionGroups: [
    {
      type: "matching_ending",
      options: [
        "selecting and engaging targets without direct human control.",
        "reducing risk to friendly personnel and reacting faster than humans.",
        "reliably distinguishing combatants from civilians.",
        "who bears responsibility for a flawed targeting decision.",
        "limited concrete success and persistent disagreement.",
        "eliminating all forms of modern warfare entirely.",
        "diffusing meaningful individual accountability.",
        "guaranteeing zero civilian casualties in every conflict.",
      ],
      questions: [
        { id: "t24p3q27", number: 27, prompt: "Autonomous weapons are defined as systems capable of", correctAnswer: "selecting and engaging targets without direct human control." },
        { id: "t24p3q28", number: 28, prompt: "Proponents argue autonomous weapons could be valuable by", correctAnswer: "reducing risk to friendly personnel and reacting faster than humans." },
        { id: "t24p3q29", number: 29, prompt: "One ethical concern is whether these systems are capable of", correctAnswer: "reliably distinguishing combatants from civilians." },
        { id: "t24p3q30", number: 30, prompt: "The 'accountability gap' concerns", correctAnswer: "who bears responsibility for a flawed targeting decision." },
        { id: "t24p3q31", number: 31, prompt: "Diffused responsibility could risk", correctAnswer: "diffusing meaningful individual accountability." },
        { id: "t24p3q32", number: 32, prompt: "International regulatory efforts have achieved", correctAnswer: "limited concrete success and persistent disagreement." },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t24p3q33", number: 33, prompt: "What principle requires distinguishing between combatants and civilians?", acceptableAnswers: ["principle of distinction", "distinction"] },
        { id: "t24p3q34", number: 34, prompt: "What principle requires military advantage to justify civilian harm risk?", acceptableAnswers: ["principle of proportionality", "proportionality"] },
        { id: "t24p3q35", number: 35, prompt: "What term describes difficulty assigning responsibility for autonomous weapon errors?", acceptableAnswers: ["accountability gap", "the accountability gap"] },
        { id: "t24p3q36", number: 36, prompt: "What scenario is given as an example where autonomous weapons could react faster than humans?", acceptableAnswers: ["intercepting missiles", "intercepting drone swarms", "missiles or drone swarms"] },
      ],
    },
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "The debate over autonomous weapons",
      summaryTemplate: "Autonomous weapons can select and engage targets without direct human (37)______. Supporters argue they could reduce risk to soldiers and react faster in critical (38)______. Critics question whether these systems can reliably meet legal principles such as distinction and (39)______. A further concern, the accountability gap, relates to who is responsible when a system makes a flawed (40)______.",
      questions: [
        { id: "t24p3q37", number: 37, acceptableAnswers: ["control"] },
        { id: "t24p3q38", number: 38, acceptableAnswers: ["scenarios", "situations"] },
        { id: "t24p3q39", number: 39, acceptableAnswers: ["proportionality"] },
        { id: "t24p3q40", number: 40, acceptableAnswers: ["decision"] },
      ],
    },
  ],
};

const READING_TEST_24 = { id: "rtest-24", number: 24, passages: [TEST24_P1, TEST24_P2, TEST24_P3] };

/* ============================================================
   DATA: READING TEST 25
   ============================================================ */
const TEST25_P1 = {
  id: "t25-p1",
  title: "The History of the Vacuum Cleaner",
  topicArea: "History",
  difficulty: "Easier",
  paragraphs: [
    { label: "A", text: "Before the vacuum cleaner's invention, keeping carpets and rugs genuinely clean required considerable and often physically demanding manual labour, typically involving removing carpets outdoors entirely and vigorously beating them with a specialised carpet beater to dislodge embedded dust and dirt, a thoroughly unpleasant, dusty, physically exhausting, and generally quite time-consuming regular household chore." },
    { label: "B", text: "Early mechanical carpet-cleaning devices, developed during the mid-to-late nineteenth century, generally worked by manually operated bellows or hand-cranked mechanisms designed to blow or otherwise forcefully direct air to dislodge dust and dirt from a carpet's surface into an attached collection container, rather than genuinely and reliably suctioning it away as later, considerably more effective machines would eventually and more successfully accomplish through a fundamentally different working principle." },
    { label: "C", text: "British engineer Hubert Cecil Booth is generally credited with developing the first genuinely effective, reliably suction-based vacuum cleaner around 1901, reportedly inspired by directly observing a considerably less effective blowing-based cleaning demonstration and confidently reasoning that reliable suction would prove a fundamentally more effective and practically reliable underlying cleaning principle. Booth's substantial, cumbersome early machines were genuinely large, petrol-powered, and mounted on horse-drawn carts, requiring long connecting hoses to be run directly into a client's building from the parked vehicle outside, making his invention initially a specialised commercial cleaning service business rather than a genuinely practical household appliance for ordinary domestic use." },
    { label: "D", text: "American inventor James Murray Spangler is generally credited with developing the first genuinely practical, portable electric vacuum cleaner intended and suitably designed for regular ordinary household use, patenting his considerably more compact design in 1908. Spangler subsequently sold his patent rights to his cousin's husband, William Hoover, whose Hoover company went on to successfully manufacture and aggressively market vacuum cleaners so successfully and pervasively that the company's own brand name genuinely and famously became a widely used generic verb for vacuuming in several English-speaking countries, a linguistic phenomenon known as genericisation." },
    { label: "E", text: "Vacuum cleaner technology has continued to advance considerably since these early pioneering designs, incorporating increasingly powerful yet compact and efficient electric motors, more effective and hygienic filtration systems including specialised HEPA filters capable of capturing exceptionally fine airborne particles, and, in recent decades, cordless and fully robotic autonomous models capable of independently navigating and cleaning a home with little or no direct ongoing human supervision or intervention required during regular routine operation." },
  ],
  questionGroups: [
    {
      type: "tfng",
      questions: [
        { id: "t25p1q1", number: 1, prompt: "Before vacuum cleaners, carpets were often cleaned by beating them outdoors.", correctAnswer: "TRUE" },
        { id: "t25p1q2", number: 2, prompt: "Early mechanical devices worked by suctioning dust away.", correctAnswer: "FALSE" },
        { id: "t25p1q3", number: 3, prompt: "Hubert Cecil Booth developed the first effective suction-based vacuum cleaner.", correctAnswer: "TRUE" },
        { id: "t25p1q4", number: 4, prompt: "Booth's early machines were small enough to be carried by hand.", correctAnswer: "FALSE" },
        { id: "t25p1q5", number: 5, prompt: "James Murray Spangler developed the first portable electric vacuum cleaner for households.", correctAnswer: "TRUE" },
        { id: "t25p1q6", number: 6, prompt: "The Hoover brand name became a generic verb for vacuuming in some countries.", correctAnswer: "TRUE" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t25p1q7", number: 7, prompt: "Early carpet cleaning before vacuum cleaners typically involved", options: ["chemical sprays", "beating carpets with a carpet beater", "washing machines", "steam cleaning"], correctAnswer: "beating carpets with a carpet beater" },
        { id: "t25p1q8", number: 8, prompt: "Early mechanical cleaning devices worked by", options: ["suction", "blowing air to dislodge dirt", "chemical dissolution", "heat treatment"], correctAnswer: "blowing air to dislodge dirt" },
        { id: "t25p1q9", number: 9, prompt: "Booth developed his suction-based cleaner around", options: ["1850", "1901", "1908", "1950"], correctAnswer: "1901" },
        { id: "t25p1q10", number: 10, prompt: "Booth's early machines were", options: ["battery-powered and small", "petrol-powered and mounted on horse-drawn carts", "solar-powered", "manually operated only"], correctAnswer: "petrol-powered and mounted on horse-drawn carts" },
        { id: "t25p1q11", number: 11, prompt: "Spangler patented his portable design in", options: ["1901", "1908", "1920", "1950"], correctAnswer: "1908" },
        { id: "t25p1q12", number: 12, prompt: "Spangler sold his patent to", options: ["Hubert Cecil Booth", "William Hoover", "a British company", "the government"], correctAnswer: "William Hoover" },
        { id: "t25p1q13", number: 13, prompt: "Recent advances in vacuum cleaner technology include", options: ["only larger machines", "cordless and robotic autonomous models", "only manual models", "steam-powered designs"], correctAnswer: "cordless and robotic autonomous models" },
      ],
    },
  ],
};

const TEST25_P2 = {
  id: "t25-p2",
  title: "The Science of Food Preservation",
  topicArea: "Science",
  difficulty: "Moderate",
  paragraphs: [
    { label: "A", text: "Modern food preservation techniques aim to extend a food product's safe edible shelf life by slowing or entirely preventing the specific microbial growth, enzymatic activity, and chemical oxidative reactions that would otherwise cause spoilage, drawing on a genuinely diverse range of underlying physical, chemical, and biological principles developed and progressively refined considerably further since traditional preservation methods such as salting, smoking, and fermentation were first developed by earlier societies many centuries ago." },
    { label: "B", text: "Refrigeration and freezing remain among the most widely used and broadly effective contemporary preservation methods, working by substantially slowing the specific biochemical reaction rates responsible for spoilage, since most relevant chemical reactions, including those actively driven by spoilage-causing microorganisms, proceed considerably more slowly at meaningfully reduced temperatures. Freezing offers additional preservation benefits beyond simple refrigeration alone, since the process of forming ice crystals also directly makes the remaining available water within food genuinely unavailable for microbial growth and reproduction, providing further additional meaningful protection against spoilage beyond simple temperature reduction alone." },
    { label: "C", text: "Modified atmosphere packaging, a considerably newer preservation technique that has become genuinely widespread particularly for fresh produce and prepared meals sold in retail settings, involves carefully and precisely replacing the normal ambient air surrounding a packaged food product with a specifically and carefully controlled gas mixture, typically containing meaningfully reduced oxygen levels and correspondingly increased carbon dioxide or nitrogen levels, since reduced oxygen availability directly slows both harmful microbial growth and unwanted oxidative spoilage reactions that would otherwise degrade food quality and safety over time." },
    { label: "D", text: "High-pressure processing represents a genuinely newer, more technologically sophisticated preservation technique, subjecting already-packaged food products to extremely high hydrostatic pressure, considerably exceeding normal standard atmospheric pressure by many thousands of times, sufficient to effectively destroy harmful spoilage-causing and pathogenic microorganisms while, notably and advantageously, preserving considerably more of a food's original fresh flavour, colour, and nutritional content than more traditional heat-based preservation and pasteurisation methods typically manage to achieve, since the specific applied pressure treatment does not require potentially damaging high temperatures to achieve reliably effective microbial destruction." },
    { label: "E", text: "Consumer preferences increasingly and measurably favour food products preserved using methods perceived as more genuinely \"natural\" or minimally processed, prompting food manufacturers and researchers alike to actively investigate and further refine preservation techniques including carefully controlled natural fermentation processes and various plant-derived natural antimicrobial compounds as potential viable alternatives to more traditional synthetic chemical preservatives, though careful, rigorous food safety testing and validation remains genuinely essential to reliably ensure that any such alternative, less conventional preservation approaches can adequately and reliably achieve equivalent food safety outcomes to established, well-validated conventional preservation methods." },
  ],
  questionGroups: [
    {
      type: "matching_heading",
      options: [
        "Newer techniques favoured by changing consumer preferences",
        "How refrigeration and freezing slow spoilage",
        "A general introduction to food preservation principles",
        "A method using controlled gas mixtures in packaging",
        "A technique using extremely high pressure instead of heat",
        "The invention of canning during the Napoleonic era",
        "Global statistics on annual food waste",
      ],
      questions: [
        { id: "t25p2q14", number: 14, prompt: "Paragraph A", correctAnswer: "iii" },
        { id: "t25p2q15", number: 15, prompt: "Paragraph B", correctAnswer: "ii" },
        { id: "t25p2q16", number: 16, prompt: "Paragraph C", correctAnswer: "iv" },
        { id: "t25p2q17", number: 17, prompt: "Paragraph D", correctAnswer: "v" },
        { id: "t25p2q18", number: 18, prompt: "Paragraph E", correctAnswer: "i" },
      ],
    },
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t25p2q19", number: 19, prompt: "Preservation methods slow microbial growth, enzymatic activity, and chemical ______ reactions.", acceptableAnswers: ["oxidative"] },
        { id: "t25p2q20", number: 20, prompt: "Freezing makes available water unavailable for microbial growth by forming ice ______.", acceptableAnswers: ["crystals"] },
        { id: "t25p2q21", number: 21, prompt: "Modified atmosphere packaging typically reduces oxygen and increases carbon dioxide or ______.", acceptableAnswers: ["nitrogen"] },
        { id: "t25p2q22", number: 22, prompt: "High-pressure processing subjects food to extremely high ______ pressure.", acceptableAnswers: ["hydrostatic"] },
        { id: "t25p2q23", number: 23, prompt: "High-pressure processing preserves more flavour than traditional ______-based methods.", acceptableAnswers: ["heat"] },
        { id: "t25p2q24", number: 24, prompt: "Consumers increasingly favour products perceived as more ______ or minimally processed.", acceptableAnswers: ["natural"] },
        { id: "t25p2q25", number: 25, prompt: "Researchers are investigating plant-derived natural ______ compounds.", acceptableAnswers: ["antimicrobial"] },
        { id: "t25p2q26", number: 26, prompt: "Rigorous food safety ______ remains essential for new preservation methods.", acceptableAnswers: ["testing"] },
      ],
    },
  ],
};

const TEST25_P3 = {
  id: "t25-p3",
  title: "The Sociology of Remote Work Culture",
  topicArea: "Sociology",
  difficulty: "Harder",
  paragraphs: [
    { label: "A", text: "The dramatic, largely pandemic-accelerated shift toward remote and hybrid work arrangements in many white-collar industries has prompted sociologists and organisational researchers to closely examine how physically distributed, geographically dispersed work fundamentally reshapes established workplace relationships, organisational culture, and individual employees' broader sense of professional belonging and identity within an employing organisation." },
    { label: "B", text: "Traditional, long-established workplace culture has historically relied considerably on physical co-presence, spontaneous unplanned interactions, and shared, observable everyday rituals, such as regular impromptu conversations near a shared coffee machine or communal casual lunch breaks, to help build meaningful interpersonal trust, informal mentorship relationships, and genuine felt organisational belonging among colleagues. Remote work arrangements necessarily and unavoidably eliminate many of these particular spontaneous, unplanned physical interaction opportunities, prompting organisations to actively experiment with deliberately structured, more formally organised virtual alternatives, including scheduled informal virtual social events and dedicated non-work-related digital communication channels, with genuinely mixed and still-evolving measurable success in practice." },
    { label: "C", text: "Research examining remote work's specific measurable effects on employee productivity has produced notably mixed findings, generally suggesting that individual outcomes depend considerably on the specific nature of the particular work task involved, an individual employee's personal home working environment and circumstances, and their specific individual role's genuine underlying degree of dependence on close, frequent collaborative interaction with colleagues. Some studies have found measurably increased individual productivity for certain focused, independent tasks conducted remotely, freed from common in-office distractions and interruptions, while other research has found correspondingly decreased effectiveness specifically for collaborative, creative work that appears to genuinely benefit considerably from spontaneous, unplanned in-person interaction and idea exchange between colleagues." },
    { label: "D", text: "Career progression and advancement represent a further area of genuine sociological concern regarding remote work arrangements, with some researchers documenting a measurable phenomenon sometimes informally termed \"proximity bias,\" in which employees who are physically present in a shared office space may receive disproportionately more positive managerial attention, informal mentorship opportunities, and ultimately more favourable career advancement opportunities compared to functionally equivalent remote colleagues performing comparably well, potentially creating meaningful new forms of workplace inequality specifically correlated with an employee's chosen or required physical working location and arrangement." },
    { label: "E", text: "Organisations continue to actively experiment with various hybrid work models specifically attempting to meaningfully balance remote work's demonstrated benefits, including improved employee work-life balance and expanded geographic talent pool access, against the genuine, well-documented challenges of adequately and durably maintaining organisational culture, ensuring equitable career advancement opportunities regardless of physical location, and successfully supporting effective collaborative work when colleagues are not consistently and reliably physically co-located together in a shared workspace, with no clear, single, universally optimal solution having yet emerged from this genuinely ongoing organisational experimentation." },
  ],
  questionGroups: [
    {
      type: "ynng",
      questions: [
        { id: "t25p3q27", number: 27, prompt: "The shift to remote work was largely accelerated by the pandemic.", correctAnswer: "YES" },
        { id: "t25p3q28", number: 28, prompt: "Virtual alternatives to spontaneous interaction have proven uniformly successful.", correctAnswer: "NO" },
        { id: "t25p3q29", number: 29, prompt: "Remote work always increases productivity regardless of the task.", correctAnswer: "NO" },
        { id: "t25p3q30", number: 30, prompt: "Collaborative, creative work may benefit from spontaneous in-person interaction.", correctAnswer: "YES" },
        { id: "t25p3q31", number: 31, prompt: "Proximity bias could disadvantage remote employees in career advancement.", correctAnswer: "YES" },
        { id: "t25p3q32", number: 32, prompt: "A single universally optimal hybrid work model has been clearly identified.", correctAnswer: "NO" },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t25p3q33", number: 33, prompt: "What shared workplace ritual is given as an example of building informal trust?", acceptableAnswers: ["coffee machine conversations", "shared coffee machine"] },
        { id: "t25p3q34", number: 34, prompt: "What term describes office-present employees receiving more favourable career treatment?", acceptableAnswers: ["proximity bias"] },
        { id: "t25p3q35", number: 35, prompt: "What benefit of remote work is mentioned regarding employee work-life?", acceptableAnswers: ["improved work-life balance", "work-life balance"] },
        { id: "t25p3q36", number: 36, prompt: "What benefit of remote work relates to hiring beyond a local area?", acceptableAnswers: ["expanded geographic talent pool", "talent pool access"] },
      ],
    },
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "How remote work reshapes organisations",
      summaryTemplate: "The shift toward remote and hybrid work has prompted researchers to examine how it affects organisational (37)______ and employee belonging. Traditional workplace culture relied on spontaneous (38)______ interactions that remote work largely eliminates. Research on productivity has produced mixed results depending on the type of (39)______ involved. Researchers have also documented 'proximity bias', in which office-based employees may receive more favourable career (40)______.",
      questions: [
        { id: "t25p3q37", number: 37, acceptableAnswers: ["culture"] },
        { id: "t25p3q38", number: 38, acceptableAnswers: ["physical"] },
        { id: "t25p3q39", number: 39, acceptableAnswers: ["task", "work"] },
        { id: "t25p3q40", number: 40, acceptableAnswers: ["advancement", "opportunities"] },
      ],
    },
  ],
};

const READING_TEST_25 = { id: "rtest-25", number: 25, passages: [TEST25_P1, TEST25_P2, TEST25_P3] };

/* ============================================================
   DATA: READING TEST 26
   ============================================================ */
const TEST26_P1 = {
  id: "t26-p1",
  title: "The Origins of the Marathon",
  topicArea: "History",
  difficulty: "Easier",
  paragraphs: [
    { label: "A", text: "The marathon running event, now a standard and prestigious fixture of the modern Olympic Games and countless major city races held worldwide, draws its name and popular founding legend from an ancient Greek story concerning a messenger named Pheidippides, who reportedly ran from the site of the Battle of Marathon to Athens, a distance of roughly forty kilometres, to deliver urgent news of a decisive Greek military victory over the invading Persian army, before collapsing and reportedly dying immediately after delivering his crucial message." },
    { label: "B", text: "Historians generally regard significant elements of this popular founding story with considerable justified scepticism, noting that the earliest surviving ancient historical accounts of the Battle of Marathon, including the detailed account written by the near-contemporary Greek historian Herodotus, make no explicit mention whatsoever of any such dramatic single long-distance run to Athens, though Herodotus does separately describe a different professional long-distance runner named Pheidippides undertaking a considerably longer run to Sparta specifically to request urgent additional military assistance before the battle itself had even taken place." },
    { label: "C", text: "When the modern Olympic Games were deliberately revived in 1896, organisers specifically sought a suitably dramatic and symbolically appropriate long-distance running event to meaningfully commemorate ancient Greek athletic heritage and history, and settled on organising a race roughly retracing the legendary route from Marathon to Athens, drawing directly and explicitly on the popular founding legend regardless of its genuinely uncertain historical accuracy or precise factual basis in the available ancient historical sources." },
    { label: "D", text: "The marathon's now-standardised official racing distance of 42.195 kilometres was not actually definitively fixed until the 1908 London Olympic Games, where the specific starting point was deliberately chosen to be Windsor Castle, allowing the young royal children to conveniently watch the race's official start from their own nursery window, with the finish line subsequently and specifically positioned directly in front of the royal viewing box within the Olympic stadium itself, an arrangement that fixed this now-globally-standardised specific racing distance somewhat arbitrarily, based primarily on logistical and ceremonial ratherthan any deeper historical or symbolic considerations." },
    { label: "E", text: "The marathon has subsequently evolved considerably from an elite, specialised athletic competition into a genuinely widespread global mass-participation phenomenon, with major city marathons in cities such as Boston, London, New York, and Tokyo now regularly attracting many tens of thousands of amateur participants alongside the small number of elite professional competitors, reflecting marathon running's broader, more recent cultural transformation into an accessible and increasingly popular personal fitness and charitable fundraising challenge pursued by a very wide range of ordinary recreational runners rather than remaining an activity exclusively for highly trained elite professional athletes alone." },
  ],
  questionGroups: [
    {
      type: "tfng",
      questions: [
        { id: "t26p1q1", number: 1, prompt: "The marathon legend involves a messenger named Pheidippides running to Athens.", correctAnswer: "TRUE" },
        { id: "t26p1q2", number: 2, prompt: "Herodotus explicitly described the famous run from Marathon to Athens.", correctAnswer: "FALSE" },
        { id: "t26p1q3", number: 3, prompt: "Herodotus described a runner travelling to Sparta before the battle.", correctAnswer: "TRUE" },
        { id: "t26p1q4", number: 4, prompt: "The marathon race was included when the modern Olympics were revived in 1896.", correctAnswer: "TRUE" },
        { id: "t26p1q5", number: 5, prompt: "The standard marathon distance was fixed based on deep historical research.", correctAnswer: "FALSE" },
        { id: "t26p1q6", number: 6, prompt: "Modern marathons only allow elite professional athletes to participate.", correctAnswer: "FALSE" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t26p1q7", number: 7, prompt: "According to legend, Pheidippides ran from Marathon to Athens to deliver news of", options: ["a natural disaster", "a Greek military victory", "a royal birth", "a trade agreement"], correctAnswer: "a Greek military victory" },
        { id: "t26p1q8", number: 8, prompt: "Herodotus describes a different run by Pheidippides to", options: ["Rome", "Sparta", "Persia", "Egypt"], correctAnswer: "Sparta" },
        { id: "t26p1q9", number: 9, prompt: "The modern Olympic Games were revived in", options: ["1876", "1896", "1908", "1920"], correctAnswer: "1896" },
        { id: "t26p1q10", number: 10, prompt: "The marathon's standard distance was fixed at the Olympics held in", options: ["Athens", "Paris", "London", "Stockholm"], correctAnswer: "London" },
        { id: "t26p1q11", number: 11, prompt: "The 1908 marathon starting point was chosen so that", options: ["it matched the ancient route exactly", "royal children could watch from their nursery", "it avoided busy roads", "it was shorter than usual"], correctAnswer: "royal children could watch from their nursery" },
        { id: "t26p1q12", number: 12, prompt: "The standard marathon distance is", options: ["26.2 kilometres", "40 kilometres", "42.195 kilometres", "50 kilometres"], correctAnswer: "42.195 kilometres" },
        { id: "t26p1q13", number: 13, prompt: "Major city marathons today attract", options: ["only elite athletes", "tens of thousands of amateur participants", "fewer participants than in the past", "only local residents"], correctAnswer: "tens of thousands of amateur participants" },
      ],
    },
  ],
};

const TEST26_P2 = {
  id: "t26-p2",
  title: "Drought-Resistant Crop Engineering",
  topicArea: "Science",
  difficulty: "Moderate",
  paragraphs: [
    { label: "A", text: "As climate change contributes to more frequent and more severe drought conditions in many major agricultural regions worldwide, researchers have intensified efforts to develop crop varieties capable of maintaining adequate, economically viable yields under conditions of significantly reduced water availability, drawing on an increasingly diverse combination of traditional selective breeding techniques and considerably newer, more precise genetic engineering approaches." },
    { label: "B", text: "Plants naturally possess a range of physiological mechanisms for coping with water scarcity, including deeper root system development capable of accessing water reserves located considerably further below the soil surface, reduced leaf surface area specifically to minimise water loss through transpiration, and specific biochemical adaptations that help protect delicate cellular structures from the physical damage caused by severe dehydration stress. Traditional selective breeding programmes have long sought to identify and combine these naturally occurring beneficial drought-tolerance traits, though this particular conventional approach can prove genuinely slow, since it depends on identifying sufficient naturally occurring genetic variation for the desired trait already present within a given crop species' existing gene pool." },
    { label: "C", text: "Modern genetic engineering techniques offer researchers the potential to considerably accelerate this traditional breeding process by directly introducing specific genes known to confer drought tolerance, sometimes sourced from entirely different plant species or even, in some experimental cases, from other biological organisms entirely, directly into a target crop's own genome. Genes affecting a plant's internal water-use efficiency, its specific stress-hormone signalling pathways, or its particular cellular osmotic regulation capacity, the ability to maintain adequate appropriate internal water balance under conditions of significant external water stress, represent particularly active and promising areas of ongoing genetic engineering research and experimentation." },
    { label: "D", text: "Field testing of drought-tolerant genetically engineered crop varieties has produced genuinely promising, encouraging results in several documented cases, with some engineered maize varieties, for instance, demonstrating meaningfully maintained yields under moderate drought stress conditions that would typically otherwise cause substantially more severe measurable yield losses in comparable conventional, non-engineered varieties. However, researchers consistently and appropriately caution that drought tolerance itself represents a genuinely complex, multifaceted trait involving numerous interacting genes and biological pathways, meaning that engineering meaningful drought resistance has, in practice, generally proven considerably more scientifically and technically challenging than engineering certain other, comparatively simpler single-gene crop traits such as herbicide tolerance." },
    { label: "E", text: "Beyond the underlying genetic engineering and breeding science itself, successfully deploying drought-resistant crops at genuinely meaningful global agricultural scale also requires carefully and appropriately navigating complex regulatory approval processes, which vary very considerably between different countries and regions, and addressing legitimate farmer concerns regarding seed cost, ready availability, and genuine compatibility with existing established local farming practices and infrastructure. Researchers and agricultural policy experts broadly agree that drought-resistant crops, while certainly not representing a single complete standalone solution to climate change's numerous and varied broader agricultural challenges, are likely to represent one genuinely important contributing component of a properly comprehensive, multifaceted adaptation strategy for global agriculture going forward." },
  ],
  questionGroups: [
    {
      type: "matching_heading",
      options: [
        "Challenges beyond the science of genetic engineering itself",
        "Natural plant mechanisms for coping with water scarcity",
        "A general introduction to the drive for drought-tolerant crops",
        "How modern genetic engineering can accelerate breeding",
        "Encouraging but qualified results from field testing",
        "The invention of irrigation systems in ancient Mesopotamia",
        "Comparing crop yields across wet and dry climates historically",
      ],
      questions: [
        { id: "t26p2q14", number: 14, prompt: "Paragraph A", correctAnswer: "iii" },
        { id: "t26p2q15", number: 15, prompt: "Paragraph B", correctAnswer: "ii" },
        { id: "t26p2q16", number: 16, prompt: "Paragraph C", correctAnswer: "iv" },
        { id: "t26p2q17", number: 17, prompt: "Paragraph D", correctAnswer: "v" },
        { id: "t26p2q18", number: 18, prompt: "Paragraph E", correctAnswer: "i" },
      ],
    },
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t26p2q19", number: 19, prompt: "Drought-tolerant plants may develop deeper ______ systems to access water.", acceptableAnswers: ["root"] },
        { id: "t26p2q20", number: 20, prompt: "Reduced leaf surface area minimises water loss through ______.", acceptableAnswers: ["transpiration"] },
        { id: "t26p2q21", number: 21, prompt: "Traditional breeding depends on existing genetic ______ within a crop species.", acceptableAnswers: ["variation"] },
        { id: "t26p2q22", number: 22, prompt: "Genetic engineering can introduce genes affecting a plant's water-use ______.", acceptableAnswers: ["efficiency"] },
        { id: "t26p2q23", number: 23, prompt: "Cellular ______ regulation helps plants maintain water balance under stress.", acceptableAnswers: ["osmotic"] },
        { id: "t26p2q24", number: 24, prompt: "Some engineered maize varieties have maintained yields under moderate drought ______.", acceptableAnswers: ["stress"] },
        { id: "t26p2q25", number: 25, prompt: "Drought tolerance is a complex trait involving numerous interacting ______.", acceptableAnswers: ["genes"] },
        { id: "t26p2q26", number: 26, prompt: "Deployment requires navigating complex ______ approval processes.", acceptableAnswers: ["regulatory"] },
      ],
    },
  ],
};

const TEST26_P3 = {
  id: "t26-p3",
  title: "The Economics of Automation and Job Displacement",
  topicArea: "Economics",
  difficulty: "Harder",
  paragraphs: [
    { label: "A", text: "Concerns regarding automation's potential to displace human workers from paid employment are, in fact, far from historically new, with broadly similar anxieties having been expressed repeatedly at previous major points of significant technological transition throughout economic history, including during the early Industrial Revolution's mechanisation of textile production and the mid-twentieth century's widespread factory automation, yet economists studying these historical episodes note that aggregate employment has, at least so far, consistently recovered and even grown over sufficiently long time horizons despite these repeated, recurring waves of technologically-driven workplace disruption." },
    { label: "B", text: "Contemporary economic analysis of automation's specific labour market effects typically distinguishes carefully between a task's genuine displacement effect, in which automation technology directly replaces specific human workers previously performing a now-automated task, and a separate, distinct reinstatement effect, in which the same underlying automation technology simultaneously creates entirely new categories of human work, whether directly related to developing, installing, and maintaining the new automation technology itself, or, more indirectly, through genuinely increased overall economic productivity and correspondingly expanded aggregate consumer demand for other complementary goods and services throughout the wider economy." },
    { label: "C", text: "Economists studying recent automation trends have found that the balance between these two competing displacement and reinstatement effects appears to vary considerably by specific industry sector, particular occupation type, and worker skill level, with routine, highly predictable, and easily codified tasks generally proving considerably more susceptible to straightforward automation than tasks genuinely requiring complex creative judgement, nuanced interpersonal skills, or physical dexterity operating effectively in highly variable, unpredictable real-world environments that remain considerably more technically challenging to fully and reliably automate using current technology." },
    { label: "D", text: "Labour economists have raised particular ongoing concern regarding automation's documented disproportionate impact specifically on middle-skill occupations, jobs that had previously offered comparatively stable, well-compensated employment without requiring extensive advanced formal higher education, a pattern of change some researchers have termed \"job polarisation,\" in which employment growth increasingly concentrates disproportionately at both the relatively high-skill and comparatively low-skill ends of the overall occupational spectrum, while middle-skill occupations correspondingly shrink considerably as a share of total available employment, potentially contributing meaningfully to rising overall income inequality within affected economies." },
    { label: "E", text: "Policy responses proposed to help address automation-related worker displacement include expanded and improved worker retraining and reskilling programmes specifically designed to help affected displaced workers transition into growing occupational fields, various proposed reforms to social safety net programmes intended to better and more flexibly accommodate increasingly common and disruptive mid-career occupational transitions, and, more controversially and still relatively untested at meaningful scale, proposals for universal basic income specifically intended to help provide a reliable economic cushion during what many economists broadly anticipate will likely be an ongoing, genuinely accelerating period of significant workplace technological disruption and adjustment across the wider economy." },
  ],
  questionGroups: [
    {
      type: "ynng",
      questions: [
        { id: "t26p3q27", number: 27, prompt: "Concerns about automation displacing workers are a genuinely new phenomenon.", correctAnswer: "NO" },
        { id: "t26p3q28", number: 28, prompt: "Aggregate employment has historically recovered after past waves of automation.", correctAnswer: "YES" },
        { id: "t26p3q29", number: 29, prompt: "The reinstatement effect always exactly cancels out the displacement effect.", correctAnswer: "NOT GIVEN" },
        { id: "t26p3q30", number: 30, prompt: "Routine, predictable tasks are generally more susceptible to automation.", correctAnswer: "YES" },
        { id: "t26p3q31", number: 31, prompt: "Job polarisation refers to growth concentrating at high- and low-skill ends of employment.", correctAnswer: "YES" },
        { id: "t26p3q32", number: 32, prompt: "Universal basic income has already been fully implemented and tested at large scale.", correctAnswer: "NO" },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t26p3q33", number: 33, prompt: "What effect describes automation directly replacing human workers on a task?", acceptableAnswers: ["displacement effect", "the displacement effect"] },
        { id: "t26p3q34", number: 34, prompt: "What effect describes automation creating new categories of human work?", acceptableAnswers: ["reinstatement effect", "the reinstatement effect"] },
        { id: "t26p3q35", number: 35, prompt: "What term describes employment growth concentrating at high- and low-skill extremes?", acceptableAnswers: ["job polarisation", "job polarization"] },
        { id: "t26p3q36", number: 36, prompt: "What kind of occupations have been particularly affected by this polarisation trend?", acceptableAnswers: ["middle-skill occupations", "middle-skill jobs"] },
      ],
    },
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Automation and the changing labour market",
      summaryTemplate: "Concerns about automation displacing workers are not historically (37)______, and past disruptions have generally been followed by employment recovery. Economists distinguish between a displacement effect and a reinstatement (38)______, which creates new categories of work. Routine tasks are more easily automated than those requiring creative judgement or interpersonal (39)______. A pattern called job polarisation has particularly affected middle-skill (40)______, potentially contributing to rising income inequality.",
      questions: [
        { id: "t26p3q37", number: 37, acceptableAnswers: ["new"] },
        { id: "t26p3q38", number: 38, acceptableAnswers: ["effect"] },
        { id: "t26p3q39", number: 39, acceptableAnswers: ["skills"] },
        { id: "t26p3q40", number: 40, acceptableAnswers: ["occupations", "jobs"] },
      ],
    },
  ],
};

const READING_TEST_26 = { id: "rtest-26", number: 26, passages: [TEST26_P1, TEST26_P2, TEST26_P3] };

/* ============================================================
   DATA: READING TEST 27
   ============================================================ */
const TEST27_P1 = {
  id: "t27-p1",
  title: "The History of Ice Cream",
  topicArea: "History",
  difficulty: "Easier",
  paragraphs: [
    { label: "A", text: "The precise origins of ice cream and similar frozen sweetened desserts remain somewhat historically uncertain, but food historians generally agree that various early forms of flavoured ice or snow, sweetened with honey or fruit and sometimes mixed with milk, were consumed and genuinely enjoyed in several ancient civilisations, including ancient China and the Persian Empire, many centuries before anything closely resembling genuinely modern ice cream, with its distinctively smooth, creamy texture, would eventually be developed." },
    { label: "B", text: "Achieving ice cream's characteristically smooth texture required solving a genuinely significant practical technical challenge: preventing the formation of large, unpleasantly gritty ice crystals during the freezing process itself. This particular problem was eventually and effectively solved through the development of specialised churning techniques, which continuously stir and agitate a sweetened, flavoured cream mixture while it steadily freezes, mechanically breaking up forming ice crystals as they develop and simultaneously and deliberately incorporating air into the mixture, together producing a considerably smoother, lighter final texture than would otherwise result from simply and passively freezing the mixture entirely undisturbed." },
    { label: "C", text: "Ice cream, in a form considerably closer and more genuinely recognisable to its modern version, became a fashionable delicacy among European aristocracy and wealthy elites from around the seventeenth century onward, though it remained, for a considerable further period, an expensive and consequently genuinely exclusive luxury treat, since reliably producing and adequately storing ice year-round, well before the invention of practical mechanical refrigeration technology, required considerable and often expensive dedicated specialised effort and infrastructure, including large insulated underground ice houses to store winter-harvested natural ice through the warmer months." },
    { label: "D", text: "Ice cream's gradual transformation into a genuinely widely and broadly accessible everyday treat accessible to ordinary people, rather than remaining an exclusive luxury reserved solely for the wealthy, occurred progressively throughout the nineteenth century, driven by several parallel interconnected technological and commercial developments, including the invention of considerably more efficient hand-cranked and later motorised churning devices, the gradual commercial availability of artificially manufactured ice no longer dependent entirely on natural winter ice harvesting, and, eventually, genuine large-scale industrial commercial ice cream production and increasingly widespread retail distribution." },
    { label: "E", text: "The twentieth century saw ice cream firmly and definitively established as a genuinely mainstream, mass-market, and remarkably affordable food product, particularly and especially following the widespread post-war commercial adoption of home refrigerator-freezers, which finally allowed ordinary consumers to conveniently and reliably store ice cream at home for later enjoyable consumption rather than needing to purchase and consume it immediately upon acquisition. Contemporary ice cream production now spans an extraordinarily diverse range from small-scale artisanal producers emphasising premium natural ingredients and traditional handcrafted techniques to enormous multinational industrial manufacturers producing many millions of litres of ice cream annually for a genuinely massive worldwide global consumer market." },
  ],
  questionGroups: [
    {
      type: "tfng",
      questions: [
        { id: "t27p1q1", number: 1, prompt: "Flavoured ice desserts were enjoyed in ancient China and Persia.", correctAnswer: "TRUE" },
        { id: "t27p1q2", number: 2, prompt: "Churning techniques help prevent large ice crystals from forming.", correctAnswer: "TRUE" },
        { id: "t27p1q3", number: 3, prompt: "Ice cream was an inexpensive, everyday treat in seventeenth-century Europe.", correctAnswer: "FALSE" },
        { id: "t27p1q4", number: 4, prompt: "Ice houses were used to store natural ice through warmer months.", correctAnswer: "TRUE" },
        { id: "t27p1q5", number: 5, prompt: "Ice cream became widely accessible to ordinary people mainly in the twentieth century, not the nineteenth.", correctAnswer: "FALSE" },
        { id: "t27p1q6", number: 6, prompt: "Home refrigerator-freezers helped establish ice cream as a mainstream product.", correctAnswer: "TRUE" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t27p1q7", number: 7, prompt: "Early flavoured ice desserts were sweetened with", options: ["sugar cane only", "honey or fruit", "artificial sweeteners", "chocolate"], correctAnswer: "honey or fruit" },
        { id: "t27p1q8", number: 8, prompt: "Churning helps ice cream achieve a smooth texture by", options: ["adding more sugar", "breaking up ice crystals and incorporating air", "heating the mixture first", "adding extra cream"], correctAnswer: "breaking up ice crystals and incorporating air" },
        { id: "t27p1q9", number: 9, prompt: "Ice cream became fashionable among European elites from around the", options: ["twelfth century", "seventeenth century", "nineteenth century", "twentieth century"], correctAnswer: "seventeenth century" },
        { id: "t27p1q10", number: 10, prompt: "Before mechanical refrigeration, ice was stored in", options: ["glass containers", "insulated underground ice houses", "wooden barrels", "clay pots"], correctAnswer: "insulated underground ice houses" },
        { id: "t27p1q11", number: 11, prompt: "Nineteenth-century developments included hand-cranked churning devices and", options: ["solar power", "artificially manufactured ice", "plastic packaging", "electric lighting"], correctAnswer: "artificially manufactured ice" },
        { id: "t27p1q12", number: 12, prompt: "Home refrigerator-freezers became widely adopted particularly", options: ["before the seventeenth century", "in the eighteenth century", "following the post-war period", "only in the twenty-first century"], correctAnswer: "following the post-war period" },
        { id: "t27p1q13", number: 13, prompt: "Contemporary ice cream production ranges from small artisanal producers to", options: ["only local shops", "enormous multinational manufacturers", "government-run factories", "single-country producers"], correctAnswer: "enormous multinational manufacturers" },
      ],
    },
  ],
};

const TEST27_P2 = {
  id: "t27-p2",
  title: "The Water Purification Process",
  topicArea: "Science",
  difficulty: "Moderate",
  paragraphs: [
    { label: "A", text: "Access to reliably clean, safe drinking water depends fundamentally on effective water purification processes capable of removing or adequately neutralising a genuinely wide range of potential contaminants, including harmful disease-causing microorganisms, suspended particulate matter, and various dissolved chemical pollutants, before water is considered safe for regular human consumption and everyday domestic use." },
    { label: "B", text: "Conventional municipal water treatment typically begins with coagulation and flocculation, processes in which specific chemicals are carefully added to raw source water to cause suspended fine particles to clump together into larger, more readily removable aggregate particles known as floc, which can then be more easily and effectively separated from the water through subsequent gravity-based sedimentation, allowing the larger, heavier floc particles to gradually settle to the bottom of a dedicated settling and treatment tank over a sufficient period of time." },
    { label: "C", text: "Filtration represents a further essential subsequent treatment step, typically passing water through layered beds of sand, gravel, and sometimes activated carbon to physically remove any remaining smaller suspended particles that successfully evaded the earlier sedimentation process, with activated carbon filtration additionally serving to further improve water's taste and odour by effectively adsorbing certain problematic dissolved organic compounds directly onto its highly porous internal surface structure." },
    { label: "D", text: "Disinfection represents the final, absolutely critical treatment step specifically intended to reliably destroy or otherwise adequately neutralise any harmful remaining disease-causing microorganisms, most commonly achieved through careful chlorination, though ultraviolet light treatment and ozonation represent genuine viable alternative or complementary disinfection methods increasingly used in some water treatment systems. Chlorination offers a particular practical advantage in that a small residual chlorine concentration can be deliberately and safely maintained throughout an extended water distribution system, providing valuable ongoing continued protection against any potential microbial recontamination as treated water travels the considerable distance from a treatment facility to individual end consumers." },
    { label: "E", text: "Beyond conventional large-scale municipal treatment infrastructure, various decentralised point-of-use water purification technologies, including household water filters, portable ultraviolet purification devices, and simple, effective solar water disinfection techniques, have proven genuinely valuable and important in regions currently lacking adequate centralised treatment infrastructure, though public health researchers consistently emphasise that reliable, adequately maintained centralised municipal treatment infrastructure generally remains the single most effective, consistent, and genuinely reliable overall long-term approach for ensuring adequate, safe water access at meaningful community-wide population scale." },
  ],
  questionGroups: [
    {
      type: "matching_heading",
      options: [
        "Decentralised alternatives for areas without central treatment",
        "How chemicals help clump particles together for removal",
        "A general introduction to why water purification matters",
        "The final step to destroy harmful microorganisms",
        "Removing remaining particles using layered filter beds",
        "The history of the first municipal water systems",
        "Comparing water quality standards across countries",
      ],
      questions: [
        { id: "t27p2q14", number: 14, prompt: "Paragraph A", correctAnswer: "iii" },
        { id: "t27p2q15", number: 15, prompt: "Paragraph B", correctAnswer: "ii" },
        { id: "t27p2q16", number: 16, prompt: "Paragraph C", correctAnswer: "v" },
        { id: "t27p2q17", number: 17, prompt: "Paragraph D", correctAnswer: "iv" },
        { id: "t27p2q18", number: 18, prompt: "Paragraph E", correctAnswer: "i" },
      ],
    },
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t27p2q19", number: 19, prompt: "Coagulation causes fine particles to clump into larger aggregates called ______.", acceptableAnswers: ["floc"] },
        { id: "t27p2q20", number: 20, prompt: "Floc particles settle to the bottom of a tank through gravity-based ______.", acceptableAnswers: ["sedimentation"] },
        { id: "t27p2q21", number: 21, prompt: "Filtration passes water through layered beds of sand, gravel, and ______.", acceptableAnswers: ["activated carbon"] },
        { id: "t27p2q22", number: 22, prompt: "Activated carbon improves taste and odour by ______ dissolved organic compounds.", acceptableAnswers: ["adsorbing"] },
        { id: "t27p2q23", number: 23, prompt: "Disinfection is most commonly achieved through ______.", acceptableAnswers: ["chlorination"] },
        { id: "t27p2q24", number: 24, prompt: "A small residual chlorine concentration protects against ______ recontamination.", acceptableAnswers: ["microbial"] },
        { id: "t27p2q25", number: 25, prompt: "Point-of-use technologies include household filters and portable ______ devices.", acceptableAnswers: ["ultraviolet"] },
        { id: "t27p2q26", number: 26, prompt: "Centralised municipal infrastructure remains the most reliable approach at ______ scale.", acceptableAnswers: ["community-wide", "population"] },
      ],
    },
  ],
};

const TEST27_P3 = {
  id: "t27-p3",
  title: "The Neuroscience of Emotional Regulation",
  topicArea: "Neuroscience",
  difficulty: "Harder",
  paragraphs: [
    { label: "A", text: "Emotional regulation, the diverse array of cognitive and behavioural processes individuals use to influence which specific emotions they experience, precisely when they experience them, and how they ultimately express or otherwise outwardly respond to them, represents a fundamental and genuinely essential component of healthy adaptive psychological functioning, with meaningfully impaired emotional regulation capacity strongly and consistently associated with numerous documented mental health conditions and difficulties." },
    { label: "B", text: "Contemporary neuroscience research has identified a genuinely complex, distributed network of interacting brain regions involved in emotional regulation, prominently including the amygdala, a small almond-shaped structure centrally involved in rapidly detecting and initially processing potential emotionally salient or threatening stimuli, and the prefrontal cortex, which exercises meaningful top-down cognitive and inhibitory regulatory control over these initial, often rapid and automatic amygdala-driven emotional responses, effectively helping determine whether and precisely how a given detected emotional response ultimately and consciously proceeds and is subsequently expressed." },
    { label: "C", text: "Different specific emotional regulation strategies appear to reliably engage these underlying neural systems in measurably distinct and sometimes quite different ways. Cognitive reappraisal, deliberately reinterpreting an emotionally significant situation's underlying meaning to meaningfully alter one's resulting emotional response to it, generally engages robust prefrontal cortex activity that measurably and reliably reduces subsequent amygdala activation and associated emotional intensity. Expressive suppression, by contrast, involving deliberately inhibiting outward visible emotional expression while the underlying subjective emotional experience itself genuinely continues largely unchanged and unabated internally, appears considerably less neurally and physiologically effective, and has been associated in various studies with measurably increased physiological stress markers despite the outwardly visible appearance of genuine emotional calm being successfully maintained." },
    { label: "D", text: "Individual differences in underlying emotional regulation capacity appear to be measurably influenced by both genetic predisposition and, notably and encouragingly, considerable cumulative early-life experience, with documented early childhood adversity and chronic developmental stress associated with measurable, lasting structural and functional changes to the developing amygdala-prefrontal cortex neural circuit, potentially at least partially helping to explain observed and well-documented individual differences in adult emotional regulation capacity and associated broader long-term mental health outcomes and vulnerabilities." },
    { label: "E", text: "This substantially improved neuroscientific understanding of emotional regulation has meaningfully informed the continued development and refinement of various therapeutic interventions, with cognitive behavioural therapy, in particular, explicitly incorporating cognitive reappraisal-based techniques given the genuinely robust research evidence specifically supporting this particular strategy's underlying neural and psychological effectiveness. Mindfulness-based interventions, which cultivate present-focused, deliberately non-judgmental awareness of one's own ongoing emotional states without necessarily requiring or attempting active direct alteration of the underlying emotional experience itself, represent a further genuinely promising complementary therapeutic approach increasingly and successfully incorporated into contemporary evidence-based mental health treatment more broadly." },
  ],
  questionGroups: [
    {
      type: "matching_ending",
      options: [
        "which emotions are experienced and how they are expressed.",
        "detecting and initially processing threatening stimuli.",
        "reduces amygdala activation and emotional intensity.",
        "increased physiological stress despite outward calm.",
        "genetic predisposition and early-life experience.",
        "cognitive reappraisal-based techniques.",
        "eliminating all emotional experience entirely.",
        "immediate and complete recovery from any mental illness.",
      ],
      questions: [
        { id: "t27p3q27", number: 27, prompt: "Emotional regulation refers to processes influencing", correctAnswer: "which emotions are experienced and how they are expressed." },
        { id: "t27p3q28", number: 28, prompt: "The amygdala is centrally involved in", correctAnswer: "detecting and initially processing threatening stimuli." },
        { id: "t27p3q29", number: 29, prompt: "Cognitive reappraisal generally", correctAnswer: "reduces amygdala activation and emotional intensity." },
        { id: "t27p3q30", number: 30, prompt: "Expressive suppression has been linked to", correctAnswer: "increased physiological stress despite outward calm." },
        { id: "t27p3q31", number: 31, prompt: "Individual differences in emotional regulation are influenced by", correctAnswer: "genetic predisposition and early-life experience." },
        { id: "t27p3q32", number: 32, prompt: "Cognitive behavioural therapy explicitly incorporates", correctAnswer: "cognitive reappraisal-based techniques." },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t27p3q33", number: 33, prompt: "What small brain structure is centrally involved in detecting emotional stimuli?", acceptableAnswers: ["amygdala", "the amygdala"] },
        { id: "t27p3q34", number: 34, prompt: "What brain region exercises top-down regulatory control over emotional responses?", acceptableAnswers: ["prefrontal cortex", "the prefrontal cortex"] },
        { id: "t27p3q35", number: 35, prompt: "What strategy involves reinterpreting a situation's meaning to change emotional response?", acceptableAnswers: ["cognitive reappraisal"] },
        { id: "t27p3q36", number: 36, prompt: "What therapeutic approach cultivates non-judgmental awareness of emotional states?", acceptableAnswers: ["mindfulness-based interventions", "mindfulness"] },
      ],
    },
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "How the brain regulates emotion",
      summaryTemplate: "Emotional regulation involves brain regions including the amygdala, which detects potentially threatening (37)______, and the prefrontal cortex, which exercises regulatory control. Cognitive reappraisal, which involves reinterpreting a situation's (38)______, reliably reduces amygdala activation. Expressive suppression, by contrast, appears less effective and is linked to increased physiological (39)______. Early-life experience can shape the developing amygdala-prefrontal circuit, and this understanding has informed therapies such as cognitive behavioural (40)______.",
      questions: [
        { id: "t27p3q37", number: 37, acceptableAnswers: ["stimuli"] },
        { id: "t27p3q38", number: 38, acceptableAnswers: ["meaning"] },
        { id: "t27p3q39", number: 39, acceptableAnswers: ["stress"] },
        { id: "t27p3q40", number: 40, acceptableAnswers: ["therapy"] },
      ],
    },
  ],
};

const READING_TEST_27 = { id: "rtest-27", number: 27, passages: [TEST27_P1, TEST27_P2, TEST27_P3] };

/* ============================================================
   DATA: READING TEST 28
   ============================================================ */
const TEST28_P1 = {
  id: "t28-p1",
  title: "The History of the Printing Press",
  topicArea: "History",
  difficulty: "Easier",
  paragraphs: [
    { label: "A", text: "Before the printing press, books throughout much of the world were laboriously copied by hand, typically by trained scribes working in monasteries or specialised commercial workshops, a slow, genuinely expensive process that meant books remained rare, costly luxury items accessible only to religious institutions, wealthy individuals, and a comparatively small educated elite, severely limiting the practical spread of written knowledge and literacy across the wider population." },
    { label: "B", text: "German goldsmith and inventor Johannes Gutenberg is generally credited with developing the first practical printing press using movable metal type in Europe around 1440, combining several existing individual technologies, including a screw-type wine press mechanism adapted for printing pressure, oil-based printing ink, and durable, reusable metal type pieces cast from a specially developed alloy, into a single genuinely revolutionary and highly efficient integrated printing system." },
    { label: "C", text: "Gutenberg's most famous surviving printed work, a beautifully produced edition of the Latin Bible completed around 1455 and now commonly known as the Gutenberg Bible, demonstrated the new technology's remarkable capabilities, though it is worth noting that movable type printing had, in fact, already been independently developed considerably earlier in China and Korea using ceramic and later metal type respectively, developments that, for various complex historical and linguistic reasons, did not achieve the same transformative, widespread social impact in East Asia that Gutenberg's press eventually achieved throughout Europe." },
    { label: "D", text: "The printing press's impact on European society proved genuinely and rapidly transformative. Book production costs fell dramatically, and the total overall number of books in circulation across Europe increased enormously within just a few decades of the press's initial introduction. This dramatically increased availability of printed material is widely credited by many historians with significantly accelerating the spread of literacy, substantially facilitating the Protestant Reformation through the rapid, widespread distribution of religious texts and pamphlets, and generally helping to meaningfully accelerate the broader spread of new scientific and philosophical ideas throughout European society during the subsequent Renaissance period." },
    { label: "E", text: "The printing press is frequently and justifiably cited by historians of technology and communication as one of the most significant and consequential inventions in human history, fundamentally and permanently transforming how information could be reliably recorded, accurately reproduced, and widely disseminated throughout society. Some media historians have even drawn direct, explicit comparisons between the printing press's transformative historical impact and that of the internet several centuries later, arguing that both technologies fundamentally and dramatically lowered the practical barriers to sharing information and ideas at a genuinely unprecedented scale for their respective eras." },
  ],
  questionGroups: [
    {
      type: "tfng",
      questions: [
        { id: "t28p1q1", number: 1, prompt: "Before the printing press, books were mainly copied by hand.", correctAnswer: "TRUE" },
        { id: "t28p1q2", number: 2, prompt: "Gutenberg invented every individual component of his printing press from scratch.", correctAnswer: "FALSE" },
        { id: "t28p1q3", number: 3, prompt: "The Gutenberg Bible was completed around 1455.", correctAnswer: "TRUE" },
        { id: "t28p1q4", number: 4, prompt: "Movable type printing was first developed in Europe.", correctAnswer: "FALSE" },
        { id: "t28p1q5", number: 5, prompt: "Book production costs increased after the printing press was introduced.", correctAnswer: "FALSE" },
        { id: "t28p1q6", number: 6, prompt: "Some historians compare the printing press's impact to that of the internet.", correctAnswer: "TRUE" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t28p1q7", number: 7, prompt: "Johannes Gutenberg was a", options: ["monk", "goldsmith", "king", "scribe"], correctAnswer: "goldsmith" },
        { id: "t28p1q8", number: 8, prompt: "Gutenberg's press adapted a mechanism from a", options: ["water wheel", "wine press", "grain mill", "clock"], correctAnswer: "wine press" },
        { id: "t28p1q9", number: 9, prompt: "The Gutenberg Bible was written in", options: ["German", "English", "Latin", "Greek"], correctAnswer: "Latin" },
        { id: "t28p1q10", number: 10, prompt: "Movable type was independently developed earlier in", options: ["France and Italy", "China and Korea", "Egypt and Greece", "Spain and Portugal"], correctAnswer: "China and Korea" },
        { id: "t28p1q11", number: 11, prompt: "The printing press is credited with helping accelerate", options: ["literacy and the Reformation", "only religious texts", "only scientific texts", "only trade documents"], correctAnswer: "literacy and the Reformation" },
        { id: "t28p1q12", number: 12, prompt: "The Reformation was facilitated by widespread distribution of", options: ["scientific journals", "religious texts and pamphlets", "government decrees", "trade agreements"], correctAnswer: "religious texts and pamphlets" },
        { id: "t28p1q13", number: 13, prompt: "Media historians compare the printing press's impact to that of", options: ["the telephone", "the internet", "radio", "television"], correctAnswer: "the internet" },
      ],
    },
  ],
};

const TEST28_P2 = {
  id: "t28-p2",
  title: "Circadian Rhythms and Shift Work",
  topicArea: "Science",
  difficulty: "Moderate",
  paragraphs: [
    { label: "A", text: "Circadian rhythms, roughly twenty-four-hour internal biological cycles governing sleep-wake patterns, hormone release, body temperature, and numerous other physiological processes, are regulated primarily by a small region of the brain known as the suprachiasmatic nucleus, which receives direct light input from the eyes and uses this information to keep the body's various internal biological clocks properly synchronised with the external day-night cycle." },
    { label: "B", text: "Shift work, particularly rotating or overnight night shifts that require employees to remain awake and alert during hours when their internal circadian rhythm strongly favours sleep, creates a persistent, chronic misalignment between an individual's internal biological clock and their externally required actual sleep-wake schedule. This misalignment, sometimes described by researchers as circadian disruption, has been consistently and robustly associated in numerous large-scale studies with a range of measurably negative health outcomes extending considerably beyond simple daytime fatigue and reduced alertness." },
    { label: "C", text: "Research has linked chronic shift work to elevated risk of several serious health conditions, including cardiovascular disease, metabolic disorders such as type 2 diabetes, and certain specific cancers, with some research bodies having gone so far as to formally classify night shift work involving persistent circadian disruption as a probable human carcinogen, reflecting the accumulated weight of relevant epidemiological evidence linking disrupted circadian rhythms to increased measurable cancer risk over time." },
    { label: "D", text: "Beyond these longer-term physical health consequences, circadian disruption also measurably impairs cognitive performance, reaction time, and decision-making quality during the specific misaligned working hours themselves, a genuinely significant practical safety concern in numerous safety-critical shift work occupations, including healthcare, transportation, and various heavy industrial settings, where impaired judgment or measurably slowed reaction times can have genuinely serious, sometimes catastrophic practical safety consequences for workers and the public alike." },
    { label: "E", text: "Various strategies have been proposed and increasingly implemented to help meaningfully mitigate shift work's negative circadian effects, including carefully designed shift scheduling that minimises rapid, disorienting rotation between different shift types, strategic use of carefully timed bright light exposure to help shift and reset circadian timing more effectively, and, in some workplaces, formal employee education programmes specifically addressing sleep hygiene and practical fatigue management strategies. Complete elimination of shift work's underlying circadian health costs, however, remains genuinely difficult to fully achieve given that certain essential services, including emergency healthcare, transportation, and various utilities, fundamentally and unavoidably require continuous, genuinely round-the-clock staffing regardless of any circadian health considerations." },
  ],
  questionGroups: [
    {
      type: "matching_heading",
      options: [
        "Health risks associated with chronic shift work",
        "The brain region that regulates circadian rhythms",
        "Strategies for reducing the negative effects of shift work",
        "Safety concerns linked to impaired performance during misaligned hours",
        "How shift work creates a mismatch with the body's internal clock",
        "The discovery of circadian rhythms in plants",
        "Comparing circadian rhythms across different animal species",
      ],
      questions: [
        { id: "t28p2q14", number: 14, prompt: "Paragraph A", correctAnswer: "ii" },
        { id: "t28p2q15", number: 15, prompt: "Paragraph B", correctAnswer: "v" },
        { id: "t28p2q16", number: 16, prompt: "Paragraph C", correctAnswer: "i" },
        { id: "t28p2q17", number: 17, prompt: "Paragraph D", correctAnswer: "iv" },
        { id: "t28p2q18", number: 18, prompt: "Paragraph E", correctAnswer: "iii" },
      ],
    },
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t28p2q19", number: 19, prompt: "Circadian rhythms are regulated primarily by the ______, a small brain region.", acceptableAnswers: ["suprachiasmatic nucleus"] },
        { id: "t28p2q20", number: 20, prompt: "The suprachiasmatic nucleus receives direct ______ input from the eyes.", acceptableAnswers: ["light"] },
        { id: "t28p2q21", number: 21, prompt: "Chronic misalignment between internal clock and schedule is called circadian ______.", acceptableAnswers: ["disruption"] },
        { id: "t28p2q22", number: 22, prompt: "Shift work has been linked to increased risk of type 2 ______.", acceptableAnswers: ["diabetes"] },
        { id: "t28p2q23", number: 23, prompt: "Some research bodies classify night shift work as a probable human ______.", acceptableAnswers: ["carcinogen"] },
        { id: "t28p2q24", number: 24, prompt: "Circadian disruption impairs cognitive performance and ______ time.", acceptableAnswers: ["reaction"] },
        { id: "t28p2q25", number: 25, prompt: "Strategic use of timed bright ______ exposure can help reset circadian timing.", acceptableAnswers: ["light"] },
        { id: "t28p2q26", number: 26, prompt: "Essential services like healthcare require continuous, round-the-clock ______.", acceptableAnswers: ["staffing"] },
      ],
    },
  ],
};

const TEST28_P3 = {
  id: "t28-p3",
  title: "The History and Ethics of Organ Transplantation",
  topicArea: "Ethics",
  difficulty: "Harder",
  paragraphs: [
    { label: "A", text: "The first successful human organ transplant, a kidney transplanted between identical twin brothers in 1954 by American surgeon Joseph Murray, represented a landmark medical achievement that had, until that specific moment, remained largely theoretical, since earlier attempted transplants between genetically non-identical individuals had consistently failed due to the recipient's immune system reliably recognising and forcefully rejecting the foreign transplanted tissue as a threatening biological invader." },
    { label: "B", text: "The subsequent development of effective immunosuppressive drugs during the following decades, medications specifically designed to suppress the recipient's immune response sufficiently to prevent organ rejection without leaving the patient dangerously vulnerable to life-threatening infection, dramatically expanded transplantation's practical viability beyond genetically identical donor-recipient pairs, enabling transplants between genetically unrelated individuals and, eventually, the routine transplantation of a considerably wider range of vital organs beyond kidneys alone, including hearts, livers, lungs, and pancreases." },
    { label: "C", text: "Despite these remarkable and continuing medical advances, organ transplantation continues to face a persistent, fundamentally significant practical challenge: chronic, severe shortage of available donor organs relative to overall patient need. Many countries have consequently adopted formal organ donation registries and various specific policy approaches intended to help increase available donor organ supply, ranging from explicit opt-in donation systems, in which individuals must actively register their informed consent to donate, to opt-out systems, in which donation is legally presumed by default unless an individual has explicitly and formally registered their specific objection beforehand." },
    { label: "D", text: "The persistent organ shortage has prompted serious, ongoing ethical debate regarding the most appropriate and fair way to allocate the genuinely limited number of available donor organs among a far larger pool of medically eligible waiting patients. Various allocation systems weigh a range of relevant factors including medical urgency, expected likely transplant success probability, and total accumulated waiting time, with different countries and healthcare systems reaching notably different specific policy conclusions regarding how precisely to weigh and balance these various genuinely legitimate but sometimes directly competing considerations against one another." },
    { label: "E", text: "Emerging technologies, including xenotransplantation, the transplantation of organs from other animal species, most commonly genetically modified pigs, into human recipients, and bioengineered artificial organs grown using a patient's own genetically matched cells to avoid rejection entirely, offer potential genuine long-term solutions to the persistent organ shortage problem, though both approaches remain firmly in comparatively early experimental stages and raise their own distinct additional ethical, safety, and practical technical questions that will require considerable further careful research and thoughtful, sustained ethical deliberation before achieving any genuinely routine widespread clinical use." },
  ],
  questionGroups: [
    {
      type: "matching_ending",
      options: [
        "between identical twin brothers in 1954.",
        "between genetically unrelated individuals.",
        "a persistent shortage of available donor organs.",
        "unless an individual has formally registered objection.",
        "medical urgency and expected success probability.",
        "other animal species, such as genetically modified pigs.",
        "only after extensive patient interviews.",
        "entirely without any need for immune suppression.",
      ],
      questions: [
        { id: "t28p3q27", number: 27, prompt: "The first successful organ transplant took place", correctAnswer: "between identical twin brothers in 1954." },
        { id: "t28p3q28", number: 28, prompt: "Immunosuppressive drugs allowed transplants to occur", correctAnswer: "between genetically unrelated individuals." },
        { id: "t28p3q29", number: 29, prompt: "Organ transplantation continues to face", correctAnswer: "a persistent shortage of available donor organs." },
        { id: "t28p3q30", number: 30, prompt: "Opt-out donation systems presume consent", correctAnswer: "unless an individual has formally registered objection." },
        { id: "t28p3q31", number: 31, prompt: "Organ allocation systems weigh factors such as", correctAnswer: "medical urgency and expected success probability." },
        { id: "t28p3q32", number: 32, prompt: "Xenotransplantation involves organs from", correctAnswer: "other animal species, such as genetically modified pigs." },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t28p3q33", number: 33, prompt: "Who performed the first successful kidney transplant in 1954?", acceptableAnswers: ["joseph murray", "murray"] },
        { id: "t28p3q34", number: 34, prompt: "What type of drugs suppress the immune response to prevent organ rejection?", acceptableAnswers: ["immunosuppressive drugs", "immunosuppressive"] },
        { id: "t28p3q35", number: 35, prompt: "What system requires individuals to actively register consent to donate?", acceptableAnswers: ["opt-in system", "opt-in"] },
        { id: "t28p3q36", number: 36, prompt: "What technology involves growing artificial organs using a patient's own cells?", acceptableAnswers: ["bioengineered artificial organs", "bioengineered organs"] },
      ],
    },
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "Transplant medicine, past and present",
      summaryTemplate: "The first successful organ transplant took place in 1954 between identical (37)______. The later development of immunosuppressive drugs allowed transplants between genetically unrelated (38)______, expanding the range of organs that could be transplanted. However, a persistent (39)______ of donor organs remains a major challenge, prompting debate over fair allocation. Emerging technologies such as xenotransplantation may offer future (40)______ to this shortage.",
      questions: [
        { id: "t28p3q37", number: 37, acceptableAnswers: ["twins"] },
        { id: "t28p3q38", number: 38, acceptableAnswers: ["individuals"] },
        { id: "t28p3q39", number: 39, acceptableAnswers: ["shortage"] },
        { id: "t28p3q40", number: 40, acceptableAnswers: ["solutions"] },
      ],
    },
  ],
};

const READING_TEST_28 = { id: "rtest-28", number: 28, passages: [TEST28_P1, TEST28_P2, TEST28_P3] };

/* ============================================================
   DATA: READING TEST 29
   ============================================================ */
const TEST29_P1 = {
  id: "t29-p1",
  title: "The Origins of Public Transport",
  topicArea: "History",
  difficulty: "Easier",
  paragraphs: [
    { label: "A", text: "Before the advent of organised public transport, most urban residents travelled on foot, since horse-drawn private carriages remained an expensive luxury accessible only to the wealthy, meaning that a typical city dweller's practical daily travel radius was, for most of human history, genuinely limited to whatever distance could be comfortably covered by walking within a reasonable amount of time." },
    { label: "B", text: "The first regularly scheduled public transport service is generally credited to Blaise Pascal, the noted French mathematician and philosopher, who in 1662 established a horse-drawn carriage service in Paris operating along fixed routes at fixed, predetermined fares, a genuinely innovative arrangement at the time, though this particular early venture ultimately proved commercially short-lived, closing after only a few years, reportedly due to escalating fares that gradually priced out its original intended working-class customer base." },
    { label: "C", text: "The omnibus, a considerably larger, horse-drawn vehicle specifically designed to carry numerous paying passengers simultaneously along a fixed regular route, emerged in early nineteenth-century France before rapidly spreading to London and other major European and American cities, representing the first genuinely successful and widely and enduringly adopted form of urban mass public transport, considerably more affordable and consequently accessible to a substantially broader segment of the urban population than earlier, more exclusive private carriage services had been." },
    { label: "D", text: "The nineteenth century subsequently saw rapid, transformative innovation in public transport technology. Horse-drawn trams running on fixed metal rails offered a smoother, more efficient ride than the omnibus's unpaved road travel, while the introduction of steam-powered and later electric trams considerably increased both practical carrying capacity and achievable travel speed. London's pioneering underground railway, opened in 1863, represented a particularly significant innovation, though its earliest steam-powered underground trains generated notably significant smoke and pollution within the necessarily enclosed tunnel environment, a problem substantially and definitively resolved only with the subsequent introduction of electric traction technology toward the century's end." },
    { label: "E", text: "Twentieth-century public transport development was subsequently shaped considerably by the parallel rise of motorised buses, which offered considerably greater route flexibility than fixed rail-based systems, and by the continued expansion of underground and elevated rail networks in many rapidly growing major cities worldwide. Contemporary public transport planning increasingly emphasises integration between different available transport modes, environmental sustainability, and equitable, genuinely broad accessibility, reflecting a renewed and growing contemporary recognition of well-designed public transport's important role in reducing traffic congestion, lowering per-capita transport emissions, and improving overall urban quality of life for city residents." },
  ],
  questionGroups: [
    {
      type: "tfng",
      questions: [
        { id: "t29p1q1", number: 1, prompt: "Before public transport, private carriages were affordable for most people.", correctAnswer: "FALSE" },
        { id: "t29p1q2", number: 2, prompt: "Blaise Pascal established an early carriage service in Paris in 1662.", correctAnswer: "TRUE" },
        { id: "t29p1q3", number: 3, prompt: "Pascal's carriage service operated successfully for many decades.", correctAnswer: "FALSE" },
        { id: "t29p1q4", number: 4, prompt: "The omnibus was more affordable than earlier private carriage services.", correctAnswer: "TRUE" },
        { id: "t29p1q5", number: 5, prompt: "London's underground railway opened in 1863.", correctAnswer: "TRUE" },
        { id: "t29p1q6", number: 6, prompt: "Early underground trains in London were powered by electricity from the start.", correctAnswer: "FALSE" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t29p1q7", number: 7, prompt: "The first regularly scheduled public transport service is credited to", options: ["a London engineer", "Blaise Pascal", "a Roman emperor", "an American inventor"], correctAnswer: "Blaise Pascal" },
        { id: "t29p1q8", number: 8, prompt: "Pascal's service reportedly closed due to", options: ["war", "escalating fares", "a lack of horses", "government regulation"], correctAnswer: "escalating fares" },
        { id: "t29p1q9", number: 9, prompt: "The omnibus first emerged in", options: ["Britain", "France", "Germany", "the United States"], correctAnswer: "France" },
        { id: "t29p1q10", number: 10, prompt: "Horse-drawn trams offered a smoother ride because they ran on", options: ["rubber tyres", "fixed metal rails", "wooden planks", "gravel paths"], correctAnswer: "fixed metal rails" },
        { id: "t29p1q11", number: 11, prompt: "Early steam-powered underground trains caused problems with", options: ["speed", "smoke and pollution", "cost", "seating capacity"], correctAnswer: "smoke and pollution" },
        { id: "t29p1q12", number: 12, prompt: "Motorised buses offered greater route flexibility than", options: ["walking", "fixed rail-based systems", "horse-drawn carriages", "bicycles"], correctAnswer: "fixed rail-based systems" },
        { id: "t29p1q13", number: 13, prompt: "Contemporary public transport planning emphasises", options: ["speed above all else", "integration, sustainability, and accessibility", "reducing passenger numbers", "eliminating rail systems"], correctAnswer: "integration, sustainability, and accessibility" },
      ],
    },
  ],
};

const TEST29_P2 = {
  id: "t29-p2",
  title: "Space Debris and Satellite Collisions",
  topicArea: "Technology",
  difficulty: "Moderate",
  paragraphs: [
    { label: "A", text: "Since the launch of the first artificial satellite in 1957, human activity in Earth orbit has left behind an accumulating quantity of space debris, including defunct satellites, spent rocket stages, and fragments generated by past collisions or deliberate destructive testing, all of which continue to orbit the Earth at extremely high velocities, posing a genuine and steadily growing collision hazard to functioning operational spacecraft." },
    { label: "B", text: "The scale of the debris problem is considerable and growing. Tracking systems currently monitor many thousands of objects larger than ten centimetres in size, while millions of smaller fragments, though individually more difficult to reliably track using current sensor technology, remain nonetheless genuinely dangerous given the extraordinarily high relative velocities typical of orbital objects, at which even a comparatively small paint fleck or minor metal fragment can potentially cause serious, sometimes mission-ending damage to an operational spacecraft or crewed vehicle upon impact." },
    { label: "C", text: "A particularly concerning theoretical scenario, first formally described by NASA scientist Donald Kessler in 1978 and consequently now commonly termed the Kessler syndrome, involves a self-perpetuating cascade in which collisions between existing orbital objects generate additional debris fragments, which then go on to cause further subsequent collisions, potentially rendering certain heavily used, valuable orbital regions genuinely unusable for a considerable extended period as the sheer density of hazardous debris continues to climb progressively and dangerously higher over time." },
    { label: "D", text: "Various approaches are actively being pursued and researched to help meaningfully address the growing space debris problem. Improved tracking and predictive collision-avoidance systems allow operational satellites to perform evasive manoeuvres when a genuinely dangerous close approach with tracked debris is reliably predicted in advance, while newer satellite designs increasingly incorporate deliberate end-of-life deorbiting capability, ensuring that a given satellite can be reliably and safely removed from valuable orbital space once its operational mission is fully complete rather than remaining as long-term additional orbital debris indefinitely." },
    { label: "E", text: "More ambitious active debris removal concepts, including robotic capture systems, specialised nets, and harpoon-based capture mechanisms specifically designed to physically capture and safely deorbit existing larger debris objects already in orbit, remain in comparatively early stages of development and represent a considerably more technically and financially challenging proposition than merely preventing future additional debris accumulation. International cooperation and agreement on shared debris mitigation standards and practices is increasingly recognised by space policy experts as genuinely essential, given that space debris, rather unlike most other environmental hazards, does not respect or recognise any national territorial boundaries whatsoever." },
  ],
  questionGroups: [
    {
      type: "matching_heading",
      options: [
        "The scale and danger posed by tracked and untracked debris",
        "A theoretical cascade scenario that concerns scientists",
        "More ambitious future solutions still in early development",
        "Current measures to track and avoid collisions",
        "How space debris has accumulated since the space age began",
        "The economics of the satellite launch industry",
        "International treaties governing territorial claims in space",
      ],
      questions: [
        { id: "t29p2q14", number: 14, prompt: "Paragraph A", correctAnswer: "v" },
        { id: "t29p2q15", number: 15, prompt: "Paragraph B", correctAnswer: "i" },
        { id: "t29p2q16", number: 16, prompt: "Paragraph C", correctAnswer: "ii" },
        { id: "t29p2q17", number: 17, prompt: "Paragraph D", correctAnswer: "iv" },
        { id: "t29p2q18", number: 18, prompt: "Paragraph E", correctAnswer: "iii" },
      ],
    },
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t29p2q19", number: 19, prompt: "The first artificial satellite was launched in ______.", acceptableAnswers: ["1957"] },
        { id: "t29p2q20", number: 20, prompt: "Tracking systems monitor thousands of objects larger than ______ centimetres.", acceptableAnswers: ["ten"] },
        { id: "t29p2q21", number: 21, prompt: "The self-perpetuating collision cascade scenario is called the ______ syndrome.", acceptableAnswers: ["kessler", "Kessler"] },
        { id: "t29p2q22", number: 22, prompt: "This scenario was first described by NASA scientist ______ in 1978.", acceptableAnswers: ["donald kessler", "Donald Kessler"] },
        { id: "t29p2q23", number: 23, prompt: "Satellites can perform ______ manoeuvres to avoid predicted collisions.", acceptableAnswers: ["evasive"] },
        { id: "t29p2q24", number: 24, prompt: "Newer satellites incorporate end-of-life ______ capability.", acceptableAnswers: ["deorbiting"] },
        { id: "t29p2q25", number: 25, prompt: "Active debris removal concepts include robotic capture systems and specialised ______.", acceptableAnswers: ["nets"] },
        { id: "t29p2q26", number: 26, prompt: "Space debris does not respect national territorial ______.", acceptableAnswers: ["boundaries"] },
      ],
    },
  ],
};

const TEST29_P3 = {
  id: "t29-p3",
  title: "The Economics of Student Loan Debt",
  topicArea: "Economics",
  difficulty: "Harder",
  paragraphs: [
    { label: "A", text: "Rising higher education costs in many countries, particularly pronounced in the United States though increasingly evident elsewhere, have led to a substantial and continuing expansion of student loan borrowing, with aggregate outstanding student debt in some countries now measuring in the many hundreds of billions or even trillions of dollars, prompting considerable ongoing debate among economists, policymakers, and affected borrowers regarding student debt's genuine broader economic consequences and appropriate policy responses." },
    { label: "B", text: "Proponents of continued reliance on widespread student borrowing as a primary higher education financing mechanism argue that, on average, higher education still reliably confers substantial lifetime earnings benefits sufficient to justify the associated debt burden for most individual borrowers, framing the underlying investment as broadly and reliably economically rational for a typical borrower despite the genuinely real short-term financial cost and associated repayment burden. Critics, however, emphasise considerable and often overlooked underlying variation in this general pattern, since actual individual returns depend substantially on specific field of study, ultimate degree completion, prevailing local labour market conditions, and other genuinely significant contributing factors that a simple, unadjusted overall average return figure can meaningfully obscure and understate." },
    { label: "C", text: "Economists have identified several plausible broader macroeconomic effects potentially associated with elevated aggregate student debt levels. Some research suggests that substantial student debt burdens may measurably delay major life milestones commonly associated with broader economic activity, including home purchases, marriage, and family formation, as individual borrowers reasonably prioritise debt repayment over other significant, discretionary long-term financial commitments. Reduced discretionary consumer spending among heavily indebted borrower populations could also, some economists argue, exert a modest but measurable broader dampening effect on overall aggregate economic demand and growth." },
    { label: "D", text: "Policy responses to rising and persistent student debt burdens vary considerably across different countries and specific jurisdictions. Some countries offer income-contingent repayment plans, in which required loan repayment amounts adjust automatically and directly based on a borrower's current actual income level, providing meaningful additional financial protection during periods of unemployment or comparatively lower earnings. Others have implemented targeted loan forgiveness programmes for borrowers working in specific designated public service roles, while some policymakers have proposed more sweeping, broader debt cancellation measures, proposals that remain considerably more politically and economically contentious given legitimate ongoing questions about overall programme fairness, total fiscal cost, and potential unintended broader economic and behavioural effects." },
    { label: "E", text: "The underlying student debt debate ultimately connects to broader, more fundamental questions regarding how societies should most appropriately and fairly finance higher education and more equitably distribute its very substantial economic and social benefits and costs. Some countries have opted for predominantly publicly funded higher education systems with minimal direct individual student cost, funded instead through broader general taxation, while others rely more heavily and substantially on individual student and family financial contributions, reflecting genuinely different underlying societal values regarding education's proper characterisation as either a shared public good deserving collective societal investment or as a fundamentally private individual investment decision undertaken primarily for personal economic benefit." },
  ],
  questionGroups: [
    {
      type: "ynng",
      questions: [
        { id: "t29p3q27", number: 27, prompt: "Aggregate student debt in some countries measures in the hundreds of billions or trillions.", correctAnswer: "YES" },
        { id: "t29p3q28", number: 28, prompt: "All borrowers experience identical financial returns from higher education.", correctAnswer: "NO" },
        { id: "t29p3q29", number: 29, prompt: "Some research suggests student debt may delay milestones like home purchases.", correctAnswer: "YES" },
        { id: "t29p3q30", number: 30, prompt: "Every country has implemented the same policy response to student debt.", correctAnswer: "NO" },
        { id: "t29p3q31", number: 31, prompt: "Income-contingent repayment plans adjust based on a borrower's current income.", correctAnswer: "YES" },
        { id: "t29p3q32", number: 32, prompt: "All countries fund higher education in exactly the same way.", correctAnswer: "NO" },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t29p3q33", number: 33, prompt: "What do proponents argue higher education reliably confers, on average, for most borrowers?", acceptableAnswers: ["lifetime earnings benefits", "earnings benefits"] },
        { id: "t29p3q34", number: 34, prompt: "What kind of repayment plans adjust based on a borrower's income?", acceptableAnswers: ["income-contingent repayment plans", "income-contingent"] },
        { id: "t29p3q35", number: 35, prompt: "What type of programme forgives loans for people in specific public roles?", acceptableAnswers: ["loan forgiveness programmes", "loan forgiveness"] },
        { id: "t29p3q36", number: 36, prompt: "What broader question does the student debt debate ultimately connect to?", acceptableAnswers: ["financing higher education", "how to finance higher education"] },
      ],
    },
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "The student debt debate",
      summaryTemplate: "Rising higher education costs have led to a substantial expansion of student loan (37)______ in many countries. Supporters argue higher education still offers strong lifetime earnings (38)______ for most borrowers, though critics note this varies considerably by field of study and other factors. Economists suggest heavy debt burdens may delay major life (39)______ such as home ownership. Policy responses include income-contingent repayment and targeted loan (40)______ programmes.",
      questions: [
        { id: "t29p3q37", number: 37, acceptableAnswers: ["borrowing"] },
        { id: "t29p3q38", number: 38, acceptableAnswers: ["benefits"] },
        { id: "t29p3q39", number: 39, acceptableAnswers: ["milestones"] },
        { id: "t29p3q40", number: 40, acceptableAnswers: ["forgiveness"] },
      ],
    },
  ],
};

const READING_TEST_29 = { id: "rtest-29", number: 29, passages: [TEST29_P1, TEST29_P2, TEST29_P3] };

/* ============================================================
   DATA: READING TEST 30
   ============================================================ */
const TEST30_P1 = {
  id: "t30-p1",
  title: "The History of the Alphabet",
  topicArea: "History",
  difficulty: "Easier",
  paragraphs: [
    { label: "A", text: "Writing systems developed independently in several ancient civilisations, but most were logographic or syllabic in nature, using individual symbols to represent entire words or syllables rather than individual distinct speech sounds, systems that, while genuinely functional, typically required learners to memorise many hundreds or even thousands of distinct individual symbols to achieve genuine practical reading fluency." },
    { label: "B", text: "The first true alphabet, in which a comparatively small set of symbols each represent individual consonant or vowel sounds rather than whole words or syllables, is generally traced to the Proto-Sinaitic script, developed by Semitic-speaking workers in the Sinai Peninsula region around 1800 BCE, who adapted a limited number of simplified Egyptian hieroglyphic symbols to represent the individual sounds of their own distinct spoken language rather than retaining the hieroglyphs' considerably more complex original logographic meanings." },
    { label: "C", text: "This foundational innovation was subsequently developed further by Phoenician traders, whose extensive maritime trading networks across the ancient Mediterranean helped spread their refined alphabetic writing system to numerous other cultures they regularly encountered and traded with. The Phoenician alphabet, consisting of twenty-two distinct symbols representing only consonant sounds, proved considerably easier and faster to learn than earlier, more complex logographic writing systems, a significant practical advantage that likely contributed substantially to its comparatively rapid subsequent adoption and further ongoing adaptation by other trading cultures throughout the wider region." },
    { label: "D", text: "Ancient Greek scribes made a further crucial and lasting innovation around the eighth century BCE by adapting several existing Phoenician consonant symbols to additionally represent vowel sounds, since the Greek language required more explicit vowel representation for genuinely clear reading comprehension than the Phoenician language's underlying structure had originally required. This resulting Greek alphabet, now including dedicated symbols for both consonants and vowels, subsequently and directly gave rise to the Latin alphabet, which the Romans further adapted and which now forms the basis of writing systems used by a very large proportion of the world's languages today, alongside the separate but related Cyrillic alphabet used by Russian and various other Slavic languages." },
    { label: "E", text: "The alphabet's genuinely significant historical importance lies substantially in its relative underlying simplicity and consequent broader accessibility: a functional alphabet's comparatively small number of distinct required symbols made learning to read and write considerably more genuinely achievable for a much broader proportion of any given population than the many thousands of individual distinct characters generally required for full practical fluency in logographic systems such as Chinese characters, a meaningful practical difference some historians argue contributed measurably, alongside numerous other significant contributing historical factors, to comparatively higher historical literacy rates in societies that adopted and used alphabetic rather than purely logographic writing systems." },
  ],
  questionGroups: [
    {
      type: "tfng",
      questions: [
        { id: "t30p1q1", number: 1, prompt: "Most early writing systems used symbols to represent entire words or syllables.", correctAnswer: "TRUE" },
        { id: "t30p1q2", number: 2, prompt: "The Proto-Sinaitic script was based entirely on original Egyptian hieroglyphic meanings.", correctAnswer: "FALSE" },
        { id: "t30p1q3", number: 3, prompt: "The Phoenician alphabet had symbols for both consonants and vowels.", correctAnswer: "FALSE" },
        { id: "t30p1q4", number: 4, prompt: "Greek scribes added vowel representation to the alphabet.", correctAnswer: "TRUE" },
        { id: "t30p1q5", number: 5, prompt: "The Latin alphabet developed directly from the Greek alphabet.", correctAnswer: "TRUE" },
        { id: "t30p1q6", number: 6, prompt: "Logographic systems generally require fewer symbols to learn than alphabets.", correctAnswer: "FALSE" },
      ],
    },
    {
      type: "mc",
      questions: [
        { id: "t30p1q7", number: 7, prompt: "The first true alphabet is generally traced to the", options: ["Egyptian hieroglyphs", "Proto-Sinaitic script", "Greek alphabet", "Latin alphabet"], correctAnswer: "Proto-Sinaitic script" },
        { id: "t30p1q8", number: 8, prompt: "The Proto-Sinaitic script was developed around", options: ["800 BCE", "1800 BCE", "500 CE", "1200 CE"], correctAnswer: "1800 BCE" },
        { id: "t30p1q9", number: 9, prompt: "The Phoenician alphabet had how many symbols?", options: ["twelve", "twenty-two", "thirty-six", "one hundred"], correctAnswer: "twenty-two" },
        { id: "t30p1q10", number: 10, prompt: "The Phoenician alphabet spread widely mainly through", options: ["military conquest", "maritime trading networks", "religious missionaries", "royal decree"], correctAnswer: "maritime trading networks" },
        { id: "t30p1q11", number: 11, prompt: "Greek scribes adapted Phoenician symbols to add", options: ["numerals", "vowel sounds", "punctuation", "musical notation"], correctAnswer: "vowel sounds" },
        { id: "t30p1q12", number: 12, prompt: "The Cyrillic alphabet is used by", options: ["Greek", "Russian and other Slavic languages", "Latin only", "Chinese"], correctAnswer: "Russian and other Slavic languages" },
        { id: "t30p1q13", number: 13, prompt: "Some historians argue alphabets contributed to", options: ["lower literacy rates", "higher historical literacy rates", "reduced trade", "slower communication"], correctAnswer: "higher historical literacy rates" },
      ],
    },
  ],
};

const TEST30_P2 = {
  id: "t30-p2",
  title: "Lab-Grown Meat and Cultivated Protein",
  topicArea: "Technology",
  difficulty: "Moderate",
  paragraphs: [
    { label: "A", text: "Cultivated meat, sometimes referred to as lab-grown or cultured meat, is produced by extracting a small sample of animal muscle cells and growing them in a controlled laboratory bioreactor environment using a nutrient-rich growth medium, rather than raising and subsequently slaughtering a complete living animal, an approach proponents argue could substantially reduce the very considerable environmental footprint, land use, and animal welfare concerns associated with conventional industrial livestock farming." },
    { label: "B", text: "The underlying production process begins with obtaining stem cells from a living animal, typically through a comparatively minor, non-lethal biopsy procedure, which are then placed in a specialised bioreactor and supplied with a carefully formulated growth medium containing the specific amino acids, sugars, vitamins, and various other nutrients the extracted cells require to successfully grow, multiply, and gradually differentiate into functional muscle and fat tissue closely resembling conventional meat." },
    { label: "C", text: "Early cultivated meat products faced considerable practical and financial challenges, most notably extremely high production costs; the first publicly demonstrated cultivated beef burger, unveiled in 2013, reportedly cost several hundred thousand dollars to produce for that single initial demonstration. Subsequent rapid technological improvements have dramatically reduced production costs since that initial demonstration, though cultivated meat generally remains measurably more expensive to produce than conventional meat in most current markets, a persistent cost gap that companies in the sector are working actively to further close through continued process refinement and eventual production scale-up." },
    { label: "D", text: "Regulatory approval represents a further significant hurdle facing widespread commercial adoption, since food safety authorities in most countries have needed to develop genuinely new dedicated regulatory frameworks specifically for this novel food production category. Singapore became the first country to grant regulatory approval for commercial cultivated meat sales in 2020, with the United States and several other countries subsequently granting their own regulatory approvals in the years that immediately followed, though widespread global regulatory approval and genuinely large-scale commercial availability remain, for the time being, still comparatively limited overall." },
    { label: "E", text: "Consumer acceptance represents an additional significant and somewhat unpredictable factor that will substantially influence cultivated meat's ultimate long-term commercial success. Survey research examining consumer attitudes reveals genuinely mixed results, with some consumers expressing considerable enthusiasm regarding cultivated meat's potential environmental and animal welfare benefits, while others report lingering discomfort with the underlying production process or harbour ongoing concerns regarding product safety and taste that will likely need to be more fully and convincingly addressed before cultivated meat can realistically achieve genuinely widespread mainstream consumer adoption at meaningful commercial scale." },
  ],
  questionGroups: [
    {
      type: "matching_heading",
      options: [
        "How consumer attitudes may shape future adoption",
        "The regulatory hurdles facing commercial approval",
        "A general introduction to cultivated meat production",
        "The steep cost challenges facing early cultivated meat",
        "The technical steps involved in growing meat from cells",
        "Comparing the taste of cultivated and conventional meat",
        "The history of vegetarian meat substitutes",
      ],
      questions: [
        { id: "t30p2q14", number: 14, prompt: "Paragraph A", correctAnswer: "iii" },
        { id: "t30p2q15", number: 15, prompt: "Paragraph B", correctAnswer: "v" },
        { id: "t30p2q16", number: 16, prompt: "Paragraph C", correctAnswer: "iv" },
        { id: "t30p2q17", number: 17, prompt: "Paragraph D", correctAnswer: "ii" },
        { id: "t30p2q18", number: 18, prompt: "Paragraph E", correctAnswer: "i" },
      ],
    },
    {
      type: "completion",
      wordLimit: "NO MORE THAN TWO WORDS",
      questions: [
        { id: "t30p2q19", number: 19, prompt: "Cultivated meat is grown in a controlled laboratory ______ environment.", acceptableAnswers: ["bioreactor"] },
        { id: "t30p2q20", number: 20, prompt: "Cells are typically obtained through a minor, non-lethal ______ procedure.", acceptableAnswers: ["biopsy"] },
        { id: "t30p2q21", number: 21, prompt: "The first publicly demonstrated cultivated beef burger was unveiled in ______.", acceptableAnswers: ["2013"] },
        { id: "t30p2q22", number: 22, prompt: "That first burger reportedly cost several hundred thousand ______ to produce.", acceptableAnswers: ["dollars"] },
        { id: "t30p2q23", number: 23, prompt: "______ became the first country to approve commercial cultivated meat sales.", acceptableAnswers: ["singapore", "Singapore"] },
        { id: "t30p2q24", number: 24, prompt: "Singapore granted this approval in ______.", acceptableAnswers: ["2020"] },
        { id: "t30p2q25", number: 25, prompt: "Some consumers report discomfort with the underlying production ______.", acceptableAnswers: ["process"] },
        { id: "t30p2q26", number: 26, prompt: "Consumer concerns about safety and ______ remain a barrier to adoption.", acceptableAnswers: ["taste"] },
      ],
    },
  ],
};

const TEST30_P3 = {
  id: "t30-p3",
  title: "The Neuroscience and Psychology of Placebo Effects",
  topicArea: "Neuroscience",
  difficulty: "Harder",
  paragraphs: [
    { label: "A", text: "The placebo effect, a measurable, genuine improvement in a patient's subjective or even objective condition following an inert, pharmacologically inactive treatment such as a sugar pill, has long been recognised in clinical medicine, traditionally regarded primarily as an inconvenient methodological confound requiring careful experimental control in clinical drug trials rather than as a genuinely interesting phenomenon meriting serious independent scientific investigation in its own right." },
    { label: "B", text: "Contemporary neuroscience research has substantially revised this dismissive earlier view, demonstrating that placebo responses involve genuine, measurable neurobiological changes rather than simply reflecting a patient's subjective misreporting or purely imagined, illusory improvement. Neuroimaging studies have shown that placebo pain treatment, for instance, activates the brain's endogenous opioid system, the body's own natural internal pain-relief mechanism, producing measurable neurochemical changes broadly comparable in certain specific respects to those produced by actual active pharmaceutical pain medication, though generally of somewhat lesser overall magnitude and consistency." },
    { label: "C", text: "Expectation and prior conditioning appear to represent central underlying mechanisms driving placebo responses. Patients who genuinely expect a given treatment to work, whether because a physician has explicitly and confidently told them so or because they have had positive successful past experiences with broadly similar treatments, tend to reliably show measurably stronger placebo responses than patients lacking any such positive expectation. This expectation-based mechanism helps meaningfully explain documented variations in placebo response strength across different specific treatment types; injections and elaborate medical procedures, generally perceived by patients as inherently more serious and consequential medical interventions than a simple oral pill, tend to reliably produce measurably stronger placebo effects than a comparable simple oral placebo pill." },
    { label: "D", text: "The related but importantly distinct nocebo effect describes the mirror-image phenomenon, in which negative expectations regarding a treatment's likely side effects can measurably cause a patient to genuinely experience negative symptoms even when they have, in objective fact, received an entirely inert, pharmacologically inactive substance. This phenomenon carries genuinely significant and direct practical clinical implications, since simply and routinely informing patients in detail about a medication's full range of theoretically possible side effects can, somewhat paradoxically, itself measurably increase the likelihood that patients will subsequently report experiencing those very same specific side effects, even when actually receiving a pharmacologically inactive placebo rather than the genuine active medication." },
    { label: "E", text: "These accumulating scientific findings raise genuinely significant and largely unresolved ethical questions regarding whether and how placebo effects might be deliberately and appropriately harnessed within mainstream, legitimate clinical medical practice, given that traditional, deeply rooted medical ethics generally and firmly require genuinely informed patient consent, which would appear, at least on its face, to directly and fundamentally conflict with deliberately deceiving a patient regarding a treatment's true pharmacological nature or actual mechanism of action. Some researchers have explored so-called \"open-label\" placebos, in which patients are explicitly and honestly told they are receiving a pharmacologically inactive placebo treatment, finding, somewhat surprisingly to many researchers, that measurable placebo effects can still meaningfully occur even under conditions of complete patient transparency and full informed knowledge." },
  ],
  questionGroups: [
    {
      type: "ynng",
      questions: [
        { id: "t30p3q27", number: 27, prompt: "Placebo effects were traditionally regarded mainly as a methodological inconvenience.", correctAnswer: "YES" },
        { id: "t30p3q28", number: 28, prompt: "Neuroimaging shows placebo responses involve no real neurobiological changes.", correctAnswer: "NO" },
        { id: "t30p3q29", number: 29, prompt: "Injections tend to produce weaker placebo effects than oral pills.", correctAnswer: "NO" },
        { id: "t30p3q30", number: 30, prompt: "The nocebo effect involves negative expectations causing negative symptoms.", correctAnswer: "YES" },
        { id: "t30p3q31", number: 31, prompt: "Informing patients of possible side effects can increase reports of those side effects.", correctAnswer: "YES" },
        { id: "t30p3q32", number: 32, prompt: "Open-label placebos have been shown to produce no effect whatsoever.", correctAnswer: "NO" },
      ],
    },
    {
      type: "short_answer",
      wordLimit: "NO MORE THAN THREE WORDS",
      questions: [
        { id: "t30p3q33", number: 33, prompt: "What internal system does placebo pain treatment activate, according to neuroimaging studies?", acceptableAnswers: ["endogenous opioid system", "opioid system"] },
        { id: "t30p3q34", number: 34, prompt: "What two mechanisms are described as central to driving placebo responses?", acceptableAnswers: ["expectation and prior conditioning", "expectation and conditioning"] },
        { id: "t30p3q35", number: 35, prompt: "What is the mirror-image phenomenon in which negative expectations cause negative symptoms?", acceptableAnswers: ["nocebo effect", "the nocebo effect"] },
        { id: "t30p3q36", number: 36, prompt: "What type of placebo involves patients being told they are receiving an inactive treatment?", acceptableAnswers: ["open-label placebo", "open-label"] },
      ],
    },
    {
      type: "completion",
      wordLimit: "ONE WORD ONLY",
      summaryTitle: "The science behind the placebo effect",
      summaryTemplate: "The placebo effect was once regarded mainly as a methodological (37)______ in clinical trials. Neuroscience research now shows that placebo responses involve genuine (38)______ changes, such as activation of the brain's natural pain-relief system. Patient (39)______ appears to be a central driver of placebo responses, with more serious-seeming treatments producing stronger effects. The related nocebo effect shows that negative expectations can cause negative (40)______, even from an inactive substance.",
      questions: [
        { id: "t30p3q37", number: 37, acceptableAnswers: ["confound", "inconvenience"] },
        { id: "t30p3q38", number: 38, acceptableAnswers: ["neurobiological"] },
        { id: "t30p3q39", number: 39, acceptableAnswers: ["expectation"] },
        { id: "t30p3q40", number: 40, acceptableAnswers: ["symptoms"] },
      ],
    },
  ],
};

const READING_TEST_30 = { id: "rtest-30", number: 30, passages: [TEST30_P1, TEST30_P2, TEST30_P3] };

const READING_TESTS = [READING_TEST_1, READING_TEST_2, READING_TEST_3, READING_TEST_4, READING_TEST_5, READING_TEST_6, READING_TEST_7, READING_TEST_8, READING_TEST_9, READING_TEST_10, READING_TEST_11, READING_TEST_12, READING_TEST_13, READING_TEST_14, READING_TEST_15, READING_TEST_16, READING_TEST_17, READING_TEST_18, READING_TEST_19, READING_TEST_20, READING_TEST_21, READING_TEST_22, READING_TEST_23, READING_TEST_24, READING_TEST_25, READING_TEST_26, READING_TEST_27, READING_TEST_28, READING_TEST_29, READING_TEST_30];
const ALL_PASSAGES = READING_TESTS.flatMap((t) => t.passages.map((p) => ({ ...p, testNumber: t.number })));

/* ============================================================
   STORAGE
   ============================================================ */
const STORAGE_KEY_TESTS = "reading-lab-test-attempts";
const STORAGE_KEY_PASSAGES = "reading-lab-passage-attempts";

async function loadFromStorage(key) {
  try {
    const res = await window.storage.get(key, false);
    if (!res || !res.value) return [];
    const parsed = JSON.parse(res.value);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}
async function saveToStorage(key, value) {
  try {
    await window.storage.set(key, JSON.stringify(value), false);
    return true;
  } catch (e) {
    return false;
  }
}

/* ============================================================
   SMALL UI PRIMITIVES (shared visual language with Writing lab)
   ============================================================ */
function TypeBadge({ children, tone = "default" }) {
  const tones = {
    default: "bg-slate-800 text-slate-300 border-slate-700",
    accent: "bg-emerald-500/10 text-emerald-400 border-emerald-500/30",
    amber: "bg-amber-500/10 text-amber-400 border-amber-500/30",
  };
  return (
    <span className={`font-data inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs tracking-wide ${tones[tone]}`}>
      {children}
    </span>
  );
}
function StatReadout({ label, value, sub }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3">
      <div className="font-data text-2xl font-bold text-emerald-400">{value}</div>
      <div className="font-body mt-0.5 text-xs uppercase tracking-wider text-slate-500">{label}</div>
      {sub ? <div className="font-body mt-1 text-xs text-slate-600">{sub}</div> : null}
    </div>
  );
}
function BandPill({ band }) {
  const n = Number(band);
  let tone = "bg-slate-800 text-slate-300 border-slate-700";
  if (n >= 7) tone = "bg-emerald-500/15 text-emerald-400 border-emerald-500/30";
  else if (n >= 5.5) tone = "bg-amber-500/15 text-amber-400 border-amber-500/30";
  else if (n > 0) tone = "bg-red-500/15 text-red-400 border-red-500/30";
  return <span className={`font-data inline-flex items-center rounded-md border px-2 py-0.5 text-sm font-bold ${tone}`}>{fmtBand(n)}</span>;
}
function PrimaryButton({ children, onClick, disabled, icon: Icon, className = "" }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`font-body inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400 ${className}`}
    >
      {children}
      {Icon ? <Icon className="h-4 w-4" /> : null}
    </button>
  );
}
function GhostButton({ children, onClick, icon: Icon, className = "" }) {
  return (
    <button
      onClick={onClick}
      className={`font-body inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-300 transition hover:border-slate-600 hover:text-white ${className}`}
    >
      {Icon ? <Icon className="h-4 w-4" /> : null}
      {children}
    </button>
  );
}

/* ============================================================
   PASSAGE READER
   ============================================================ */
function PassageReader({ passage }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950 p-5">
      <div className="mb-3 flex items-center gap-2">
        <TypeBadge tone="accent">{passage.topicArea}</TypeBadge>
        <TypeBadge>{passage.difficulty}</TypeBadge>
      </div>
      <h3 className="font-display mb-3 text-xl font-bold text-white">{passage.title}</h3>
      <div className="space-y-3">
        {passage.paragraphs.map((para) => (
          <div key={para.label} className="flex gap-3">
            <div className="font-data flex h-6 w-6 flex-shrink-0 items-center justify-center rounded bg-slate-800 text-xs font-bold text-emerald-400">
              {para.label}
            </div>
            <p className="font-body text-sm leading-relaxed text-slate-300">{para.text}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ============================================================
   QUESTION GROUP RENDERER
   Handles all question types; in review mode shows correct/
   incorrect state and reveals correct answers.
   ============================================================ */
function ToggleAnswer({ options, value, onChange, review, correct, disabled }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((opt) => {
        const active = value === opt;
        let cls = "border-slate-700 text-slate-400 hover:border-slate-500";
        if (active && !review) cls = "border-emerald-500 bg-emerald-500/10 text-emerald-300";
        if (review) {
          if (opt === correct) cls = "border-emerald-500 bg-emerald-500/10 text-emerald-300";
          else if (active && opt !== correct) cls = "border-red-500 bg-red-500/10 text-red-300";
        }
        return (
          <button
            key={opt}
            disabled={disabled}
            onClick={() => onChange(opt)}
            className={`font-data rounded-md border px-2.5 py-1 text-xs font-semibold transition ${cls}`}
          >
            {opt}
          </button>
        );
      })}
    </div>
  );
}

function TextAnswer({ value, onChange, review, correct, isCorrect, disabled, placeholder }) {
  return (
    <div>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        placeholder={placeholder}
        className={`font-data w-full max-w-xs rounded-lg border bg-slate-900 px-3 py-1.5 text-sm text-slate-100 outline-none focus:border-emerald-500/50 ${
          review ? (isCorrect ? "border-emerald-500/60" : "border-red-500/60") : "border-slate-700"
        }`}
      />
      {review && !isCorrect ? <div className="font-body mt-1 text-xs text-emerald-400">Correct: {correct}</div> : null}
    </div>
  );
}

function QuestionRow({ number, children, review, isCorrect }) {
  return (
    <div className="flex items-start gap-3 py-2">
      <div
        className={`font-data mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded text-xs font-bold ${
          review ? (isCorrect ? "bg-emerald-500/15 text-emerald-400" : "bg-red-500/15 text-red-400") : "bg-slate-800 text-slate-400"
        }`}
      >
        {review ? (isCorrect ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />) : number}
      </div>
      <div className="flex-1">{children}</div>
    </div>
  );
}

/* ============================================================
   OFFICIAL-STYLE INSTRUCTIONS — generated dynamically so box
   numbers always match the actual question range, exactly the
   way Cambridge phrases each task type on the real paper.
   ============================================================ */
const ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x", "xi", "xii"];

function questionRange(questions) {
  const nums = questions.map((q) => q.number);
  const min = Math.min(...nums), max = Math.max(...nums);
  return min === max ? `${min}` : `${min}\u2013${max}`;
}

function officialInstructions(group) {
  const range = questionRange(group.questions);
  switch (group.type) {
    case "tfng":
      return `Do the following statements agree with the information given in the passage?\n\nIn boxes ${range} on your answer sheet, write\n\nTRUE\u2003\u2003if the statement agrees with the information\nFALSE\u2003\u2003if the statement contradicts the information\nNOT GIVEN\u2003\u2003if there is no information on this`;
    case "ynng":
      return `Do the following statements agree with the claims of the writer?\n\nIn boxes ${range} on your answer sheet, write\n\nYES\u2003\u2003if the statement agrees with the claims of the writer\nNO\u2003\u2003if the statement contradicts the claims of the writer\nNOT GIVEN\u2003\u2003if it is impossible to say what the writer thinks about this`;
    case "mc":
      return `Choose the correct letter, A, B, C or D.\n\nWrite your answers in boxes ${range} on your answer sheet.`;
    case "matching_heading": {
      const lastRoman = ROMAN[group.options.length - 1];
      return `The reading passage has ${group.questions.length} paragraphs. Choose the correct heading for each paragraph from the list of headings below.\n\nWrite the correct number, i\u2013${lastRoman}, in boxes ${range} on your answer sheet.\n\nNB There are more headings than paragraphs, so you will not use all of them.`;
    }
    case "matching_info": {
      const lastLetter = group.options[group.options.length - 1];
      return `Which paragraph contains the following information?\n\nWrite the correct letter, A\u2013${lastLetter}, in boxes ${range} on your answer sheet.\n\nNB You may use any letter more than once.`;
    }
    case "matching_ending": {
      const lastLetter = String.fromCharCode(65 + group.options.length - 1);
      return `Complete each sentence with the correct ending, A\u2013${lastLetter}, below.\n\nWrite the correct letter in boxes ${range} on your answer sheet.`;
    }
    case "completion":
      return `Complete the ${group.summaryTemplate ? "summary" : "sentences"} below.\n\nChoose ${group.wordLimit} from the passage for each answer.\n\nWrite your answers in boxes ${range} on your answer sheet.`;
    case "short_answer":
      return `Answer the questions below.\n\nChoose ${group.wordLimit} from the passage for each answer.\n\nWrite your answers in boxes ${range} on your answer sheet.`;
    default:
      return "";
  }
}

function QuestionsHeader({ group }) {
  return (
    <div className="mb-2 flex items-center gap-2">
      <div className="font-data rounded bg-slate-800 px-2 py-0.5 text-xs font-bold tracking-wide text-emerald-400">
        Questions {questionRange(group.questions)}
      </div>
    </div>
  );
}

function QuestionGroupRenderer({ group, answers, onAnswerChange, review, resultsById }) {
  const setAns = (id, val) => onAnswerChange(id, val);

  if (group.type === "tfng" || group.type === "ynng") {
    const options = group.type === "tfng" ? ["TRUE", "FALSE", "NOT GIVEN"] : ["YES", "NO", "NOT GIVEN"];
    return (
      <div className="mb-6">
        <QuestionsHeader group={group} />
        <p className="font-body mb-3 whitespace-pre-line text-xs italic leading-relaxed text-slate-500">{officialInstructions(group)}</p>
        {group.questions.map((q) => {
          const r = resultsById ? resultsById[q.id] : null;
          return (
            <QuestionRow key={q.id} number={q.number} review={review} isCorrect={r ? r.correct : false}>
              <p className="font-body mb-1.5 text-sm text-slate-200">{q.prompt}</p>
              <ToggleAnswer
                options={options}
                value={answers[q.id] || ""}
                onChange={(v) => setAns(q.id, v)}
                review={review}
                correct={q.correctAnswer}
                disabled={review}
              />
            </QuestionRow>
          );
        })}
      </div>
    );
  }

  if (group.type === "mc") {
    return (
      <div className="mb-6">
        <QuestionsHeader group={group} />
        <p className="font-body mb-3 whitespace-pre-line text-xs italic leading-relaxed text-slate-500">{officialInstructions(group)}</p>
        {group.questions.map((q) => {
          const r = resultsById ? resultsById[q.id] : null;
          return (
            <QuestionRow key={q.id} number={q.number} review={review} isCorrect={r ? r.correct : false}>
              <p className="font-body mb-1.5 text-sm text-slate-200">{q.prompt}</p>
              <div className="space-y-1">
                {q.options.map((opt) => {
                  const active = answers[q.id] === opt;
                  let cls = "border-slate-800 text-slate-400 hover:border-slate-600";
                  if (active && !review) cls = "border-emerald-500 bg-emerald-500/10 text-emerald-200";
                  if (review) {
                    if (opt === q.correctAnswer) cls = "border-emerald-500 bg-emerald-500/10 text-emerald-200";
                    else if (active) cls = "border-red-500 bg-red-500/10 text-red-200";
                  }
                  return (
                    <button
                      key={opt}
                      disabled={review}
                      onClick={() => setAns(q.id, opt)}
                      className={`font-body block w-full rounded-lg border px-3 py-1.5 text-left text-xs transition ${cls}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </QuestionRow>
          );
        })}
      </div>
    );
  }

  if (group.type === "matching_heading") {
    return (
      <div className="mb-6">
        <QuestionsHeader group={group} />
        <p className="font-body mb-3 whitespace-pre-line text-xs italic leading-relaxed text-slate-500">{officialInstructions(group)}</p>
        <div className="mb-3 rounded-lg border border-slate-800 bg-slate-900/60 p-3">
          <div className="font-data mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">List of Headings</div>
          {group.options.map((opt, i) => (
            <p key={i} className="font-body text-xs text-slate-400">
              <span className="font-data text-slate-600">{ROMAN[i]}.</span> {opt}
            </p>
          ))}
        </div>
        {group.questions.map((q) => {
          const r = resultsById ? resultsById[q.id] : null;
          return (
            <QuestionRow key={q.id} number={q.number} review={review} isCorrect={r ? r.correct : false}>
              <p className="font-body mb-1.5 text-sm font-semibold text-slate-200">{q.prompt}</p>
              <select
                value={answers[q.id] || ""}
                onChange={(e) => setAns(q.id, e.target.value)}
                disabled={review}
                className={`font-data rounded-lg border bg-slate-900 px-2 py-1 text-xs text-slate-100 outline-none ${
                  review ? (r && r.correct ? "border-emerald-500/60" : "border-red-500/60") : "border-slate-700"
                }`}
              >
                <option value="">— choose —</option>
                {group.options.map((opt, i) => (
                  <option key={i} value={ROMAN[i]}>
                    {ROMAN[i]}. {opt}
                  </option>
                ))}
              </select>
              {review && r && !r.correct ? (
                <span className="font-body ml-2 text-xs text-emerald-400">
                  Correct: {q.correctAnswer}. {group.options[ROMAN.indexOf(q.correctAnswer)]}
                </span>
              ) : null}
            </QuestionRow>
          );
        })}
      </div>
    );
  }

  if (group.type === "matching_info" || group.type === "matching_ending") {
    return (
      <div className="mb-6">
        <QuestionsHeader group={group} />
        <p className="font-body mb-3 whitespace-pre-line text-xs italic leading-relaxed text-slate-500">{officialInstructions(group)}</p>
        {group.type === "matching_ending" ? (
          <div className="mb-3 rounded-lg border border-slate-800 bg-slate-900/60 p-3">
            {group.options.map((opt, i) => (
              <p key={i} className="font-body text-xs text-slate-400">
                <span className="font-data text-slate-600">{String.fromCharCode(65 + i)}.</span> {opt}
              </p>
            ))}
          </div>
        ) : null}
        {group.questions.map((q) => {
          const r = resultsById ? resultsById[q.id] : null;
          return (
            <QuestionRow key={q.id} number={q.number} review={review} isCorrect={r ? r.correct : false}>
              <p className="font-body mb-1.5 text-sm text-slate-200">{q.prompt}</p>
              <select
                value={answers[q.id] || ""}
                onChange={(e) => setAns(q.id, e.target.value)}
                disabled={review}
                className={`font-data rounded-lg border bg-slate-900 px-2 py-1 text-xs text-slate-100 outline-none ${
                  review ? (r && r.correct ? "border-emerald-500/60" : "border-red-500/60") : "border-slate-700"
                }`}
              >
                <option value="">— choose —</option>
                {group.options.map((opt, i) => (
                  <option key={i} value={group.type === "matching_ending" ? opt : opt}>
                    {group.type === "matching_ending" ? `${String.fromCharCode(65 + i)}. ${opt}` : opt}
                  </option>
                ))}
              </select>
              {review && r && !r.correct ? (
                <span className="font-body ml-2 text-xs text-emerald-400">
                  Correct: {group.type === "matching_ending" ? `${String.fromCharCode(65 + group.options.indexOf(q.correctAnswer))}. ${q.correctAnswer}` : q.correctAnswer}
                </span>
              ) : null}
            </QuestionRow>
          );
        })}
      </div>
    );
  }

  if (group.type === "completion" && group.summaryTemplate) {
    const parts = group.summaryTemplate.split(/(\(\d+\)______)/g);
    return (
      <div className="mb-6">
        <QuestionsHeader group={group} />
        <p className="font-body mb-3 whitespace-pre-line text-xs italic leading-relaxed text-slate-500">{officialInstructions(group)}</p>
        {group.summaryTitle ? <p className="font-body mb-2 text-sm font-semibold text-slate-200">{group.summaryTitle}</p> : null}
        <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-4 font-body text-sm leading-loose text-slate-300">
          {parts.map((part, i) => {
            const m = part.match(/^\((\d+)\)______$/);
            if (!m) return <span key={i}>{part}</span>;
            const num = parseInt(m[1], 10);
            const q = group.questions.find((qq) => qq.number === num);
            if (!q) return <span key={i}>{part}</span>;
            const r = resultsById ? resultsById[q.id] : null;
            return (
              <span key={i} className="mx-1 inline-flex items-center gap-1 align-middle">
                <span className="font-data text-xs text-slate-600">({num})</span>
                <input
                  type="text"
                  value={answers[q.id] || ""}
                  onChange={(e) => setAns(q.id, e.target.value)}
                  disabled={review}
                  className={`font-data inline-block w-28 rounded border bg-slate-950 px-2 py-0.5 text-xs text-slate-100 outline-none focus:border-emerald-500/50 ${
                    review ? (r && r.correct ? "border-emerald-500/60" : "border-red-500/60") : "border-slate-700"
                  }`}
                />
                {review && r && !r.correct ? <span className="font-body text-xs text-emerald-400">({q.acceptableAnswers[0]})</span> : null}
              </span>
            );
          })}
        </div>
      </div>
    );
  }

  if (group.type === "completion" || group.type === "short_answer") {
    return (
      <div className="mb-6">
        <QuestionsHeader group={group} />
        <p className="font-body mb-3 whitespace-pre-line text-xs italic leading-relaxed text-slate-500">{officialInstructions(group)}</p>
        {group.questions.map((q) => {
          const r = resultsById ? resultsById[q.id] : null;
          return (
            <QuestionRow key={q.id} number={q.number} review={review} isCorrect={r ? r.correct : false}>
              <p className="font-body mb-1.5 text-sm text-slate-200">{q.prompt}</p>
              <TextAnswer
                value={answers[q.id] || ""}
                onChange={(v) => setAns(q.id, v)}
                review={review}
                correct={q.acceptableAnswers[0]}
                isCorrect={r ? r.correct : false}
                disabled={review}
                placeholder="Type your answer"
              />
            </QuestionRow>
          );
        })}
      </div>
    );
  }

  return null;
}

/* ============================================================
   TEST LIST SCREEN (Full Tests)
   ============================================================ */
function ReadingTestCard({ test, attempt, onStart, onViewResult }) {
  return (
    <div className="flex flex-col rounded-xl border border-slate-800 bg-slate-900/60 p-4 transition hover:border-emerald-500/40">
      <div className="mb-2.5 flex items-center justify-between">
        <span className="font-data text-xs font-bold tracking-wide text-slate-500">TEST {String(test.number).padStart(2, "0")}</span>
        {attempt ? <BandPill band={attempt.band} /> : <span className="font-data text-xs text-slate-600">Not started</span>}
      </div>
      {test.passages.map((p, i) => (
        <div key={p.id} className="mb-1 flex items-center gap-1.5">
          <span className="font-data text-xs text-slate-600">P{i + 1}</span>
          <span className="font-body text-xs text-slate-300">{p.title}</span>
        </div>
      ))}
      <div className="mt-3 flex gap-2">
        {attempt ? (
          <>
            <GhostButton onClick={() => onViewResult(attempt)} className="flex-1 py-1.5 text-xs">Review</GhostButton>
            <GhostButton onClick={() => onStart(test)} className="py-1.5 text-xs">Retake</GhostButton>
          </>
        ) : (
          <PrimaryButton onClick={() => onStart(test)} icon={ArrowRight} className="w-full py-1.5 text-xs">Start test</PrimaryButton>
        )}
      </div>
    </div>
  );
}

function TestListScreen({ testAttempts, onStartTest, onViewResult }) {
  const attemptByTest = useMemo(() => {
    const map = {};
    for (const a of testAttempts) if (!map[a.testId]) map[a.testId] = a;
    return map;
  }, [testAttempts]);
  const completedCount = Object.keys(attemptByTest).length;
  const avgBand = useMemo(() => {
    if (testAttempts.length === 0) return "—";
    return fmtBand(testAttempts.reduce((s, a) => s + a.band, 0) / testAttempts.length);
  }, [testAttempts]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-8">
        <div className="font-data mb-2 text-xs uppercase tracking-widest text-emerald-400">Module File // IELTS Academic Reading</div>
        <h1 className="font-display text-3xl font-bold text-white sm:text-4xl">
          30 full mock tests.<br />Real answer-key grading.
        </h1>
        <p className="font-body mt-3 max-w-2xl text-slate-400">
          Each test is 3 original passages and 40 questions, exactly like the real exam — 60 minutes, every official
          question type. Every answer is checked against a fixed key, instantly, the same way the real test works.
        </p>
        <div className="mt-6 grid grid-cols-3 gap-3 sm:max-w-md">
          <StatReadout label="Tests" value="30" />
          <StatReadout label="Completed" value={`${completedCount}/30`} />
          <StatReadout label="Avg. band" value={avgBand} />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {READING_TESTS.map((test) => (
          <ReadingTestCard key={test.id} test={test} attempt={attemptByTest[test.id]} onStart={onStartTest} onViewResult={onViewResult} />
        ))}
      </div>
    </div>
  );
}

/* ============================================================
   TEST RUNNER SCREEN
   ============================================================ */
function TestRunnerScreen({ test, onExit, onComplete }) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [answers, setAnswers] = useState({});
  const [seconds, setSeconds] = useState(60 * 60);
  const [running, setRunning] = useState(true);
  const intervalRef = useRef(null);

  useEffect(() => {
    if (running) intervalRef.current = setInterval(() => setSeconds((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(intervalRef.current);
  }, [running]);

  function setAnswer(id, val) {
    setAnswers((a) => ({ ...a, [id]: val }));
  }

  const activePassage = test.passages[activeIdx];
  const answeredCount = Object.values(answers).filter((v) => v && v.trim && v.trim() !== "").length;

  function handleFinish() {
    setRunning(false);
    const result = gradeTest(test, answers);
    onComplete({
      id: `rt-${Date.now()}`,
      testId: test.id,
      testNumber: test.number,
      date: new Date().toISOString(),
      raw: result.raw,
      total: result.total,
      band: result.band,
      answers,
      results: result.results,
    });
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <div className="mb-4 flex items-center justify-between">
        <button onClick={onExit} className="font-body inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-300">
          <ChevronLeft className="h-4 w-4" /> Exit test
        </button>
        <div className="flex items-center gap-3">
          <span className="font-data text-xs text-slate-500">{answeredCount}/40 answered</span>
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5">
            <Clock className={`h-3.5 w-3.5 ${seconds < 300 ? "text-red-400" : "text-slate-500"}`} />
            <span className={`font-data text-sm font-bold ${seconds < 300 ? "text-red-400" : "text-slate-100"}`}>{formatTime(seconds)}</span>
          </div>
        </div>
      </div>

      <div className="mb-4 flex gap-2">
        {test.passages.map((p, i) => (
          <button
            key={p.id}
            onClick={() => setActiveIdx(i)}
            className={`font-body flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition ${
              activeIdx === i ? "bg-emerald-500 text-slate-950" : "bg-slate-900 text-slate-400 hover:text-slate-200"
            }`}
          >
            Passage {i + 1}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="lg:sticky lg:top-20 lg:self-start">
          <PassageReader passage={activePassage} />
        </div>
        <div>
          {activePassage.questionGroups.map((g, gi) => (
            <QuestionGroupRenderer key={gi} group={g} answers={answers} onAnswerChange={setAnswer} review={false} resultsById={null} />
          ))}
        </div>
      </div>

      <div className="mt-6 flex items-center justify-between border-t border-slate-800 pt-5">
        <span className="font-body text-xs text-slate-500">Answers are saved as you move between passages — nothing is lost.</span>
        <PrimaryButton onClick={handleFinish} icon={Send}>Finish test &amp; see results</PrimaryButton>
      </div>
    </div>
  );
}

/* ============================================================
   RESULTS / REVIEW SCREEN
   ============================================================ */
function ReadingResultsScreen({ attempt, test, onBack, onRetry, onHistory }) {
  const [revealed, setRevealed] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  useEffect(() => {
    setRevealed(false);
    const t = setTimeout(() => setRevealed(true), 150);
    return () => clearTimeout(t);
  }, [attempt.id]);

  const resultsById = useMemo(() => {
    const map = {};
    attempt.results.forEach((r) => { map[r.questionId] = r; });
    return map;
  }, [attempt]);

  const activePassage = test ? test.passages[activeIdx] : null;
  const passageScore = useMemo(() => {
    if (!activePassage) return { correct: 0, total: 0 };
    let correct = 0, total = 0;
    activePassage.questionGroups.forEach((g) => g.questions.forEach((q) => {
      total++;
      if (resultsById[q.id] && resultsById[q.id].correct) correct++;
    }));
    return { correct, total };
  }, [activePassage, resultsById]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <button onClick={onBack} className="font-body mb-4 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-300">
        <ChevronLeft className="h-4 w-4" /> Back to full tests
      </button>

      <div className="mb-6 rounded-2xl border border-emerald-500/20 bg-gradient-to-br from-emerald-500/10 via-slate-900 to-slate-900 p-6 text-center sm:p-10">
        <div className="font-data mb-2 text-xs uppercase tracking-widest text-emerald-400">
          Test {attempt.testNumber} of 30 · {attempt.raw} / {attempt.total} correct
        </div>
        <div className={`font-display mx-auto text-6xl font-bold text-white transition-all duration-700 sm:text-7xl ${revealed ? "scale-100 opacity-100" : "scale-90 opacity-0"}`}>
          {fmtBand(attempt.band)}
        </div>
        <div className="font-body mt-2 text-sm text-slate-400">Band score, based on the official raw-score conversion table</div>
        <div className="font-body mt-1 text-xs text-slate-600">Scored {new Date(attempt.date).toLocaleDateString()}</div>
      </div>

      {test ? (
        <>
          <div className="mb-4 flex gap-2">
            {test.passages.map((p, i) => (
              <button
                key={p.id}
                onClick={() => setActiveIdx(i)}
                className={`font-body flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  activeIdx === i ? "bg-emerald-500 text-slate-950" : "bg-slate-900 text-slate-400 hover:text-slate-200"
                }`}
              >
                Passage {i + 1}
              </button>
            ))}
          </div>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-display text-lg font-bold text-white">{activePassage.title}</h3>
            <span className="font-data text-sm text-slate-400">{passageScore.correct}/{passageScore.total} correct</span>
          </div>
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="lg:sticky lg:top-20 lg:self-start">
              <PassageReader passage={activePassage} />
            </div>
            <div>
              {activePassage.questionGroups.map((g, gi) => (
                <QuestionGroupRenderer key={gi} group={g} answers={attempt.answers} onAnswerChange={() => {}} review resultsById={resultsById} />
              ))}
            </div>
          </div>
        </>
      ) : null}

      <div className="mt-6 flex flex-wrap gap-3">
        <PrimaryButton onClick={onBack} icon={ArrowRight}>Back to full tests</PrimaryButton>
        <GhostButton onClick={onHistory} icon={HistoryIcon}>View progress</GhostButton>
      </div>
    </div>
  );
}

/* ============================================================
   QUICK PRACTICE — single passage at a time
   ============================================================ */
function PassageListScreen({ passageAttempts, onSelectPassage }) {
  const attemptByPassage = useMemo(() => {
    const map = {};
    for (const a of passageAttempts) if (!map[a.passageId]) map[a.passageId] = a;
    return map;
  }, [passageAttempts]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-6">
        <div className="font-data mb-2 text-xs uppercase tracking-widest text-emerald-400">Quick Practice · Single Passages</div>
        <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">Drill one passage at a time</h1>
        <p className="font-body mt-2 max-w-2xl text-sm text-slate-400">
          Prefer full timed tests? Head to the <span className="text-slate-200">Full Tests</span> tab. This view lets
          you isolate one passage and its ~13 questions without the 60-minute clock.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {ALL_PASSAGES.map((p) => {
          const a = attemptByPassage[p.id];
          return (
            <button
              key={p.id}
              onClick={() => onSelectPassage(p)}
              className="group flex flex-col items-start rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-left transition hover:border-emerald-500/40"
            >
              <div className="mb-2 flex w-full items-center justify-between">
                <TypeBadge tone="accent">{p.topicArea}</TypeBadge>
                {a ? <BandPill band={a.band} /> : null}
              </div>
              <div className="font-display text-base font-semibold text-slate-100 group-hover:text-white">{p.title}</div>
              <div className="font-body mt-1.5 text-xs text-slate-500">{p.difficulty} · {countQuestions(p)} questions · from Test {p.testNumber}</div>
              <div className="font-body mt-3 inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
                {a ? "Practice again" : "Start practising"} <ArrowRight className="h-3 w-3" />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function PassageRunnerScreen({ passage, onBack, onSubmit }) {
  const [answers, setAnswers] = useState({});
  function setAnswer(id, val) {
    setAnswers((a) => ({ ...a, [id]: val }));
  }
  const total = countQuestions(passage);
  const answeredCount = Object.values(answers).filter((v) => v && v.trim && v.trim() !== "").length;

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <button onClick={onBack} className="font-body mb-4 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-300">
        <ChevronLeft className="h-4 w-4" /> Back to passages
      </button>
      <div className="mb-4 flex items-center justify-between">
        <span className="font-data text-xs uppercase tracking-widest text-slate-500">Quick Practice</span>
        <span className="font-data text-xs text-slate-500">{answeredCount}/{total} answered</span>
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="lg:sticky lg:top-20 lg:self-start">
          <PassageReader passage={passage} />
        </div>
        <div>
          {passage.questionGroups.map((g, gi) => (
            <QuestionGroupRenderer key={gi} group={g} answers={answers} onAnswerChange={setAnswer} review={false} resultsById={null} />
          ))}
        </div>
      </div>
      <div className="mt-6 flex items-center justify-between border-t border-slate-800 pt-5">
        <span className="font-body text-xs text-slate-500">Graded instantly against the answer key — no waiting.</span>
        <PrimaryButton onClick={() => onSubmit(answers)} icon={Send}>Check answers</PrimaryButton>
      </div>
    </div>
  );
}

function gradePassage(passage, userAnswers) {
  const results = [];
  let raw = 0;
  passage.questionGroups.forEach((group) => {
    group.questions.forEach((q) => {
      const userAnswer = userAnswers[q.id] || "";
      let correct = false;
      let correctDisplay = "";
      if (group.type === "completion" || group.type === "short_answer") {
        correct = answerMatches(userAnswer, q.acceptableAnswers);
        correctDisplay = q.acceptableAnswers[0];
      } else {
        correct = normalize(userAnswer) === normalize(q.correctAnswer);
        correctDisplay = q.correctAnswer;
      }
      if (correct) raw += 1;
      results.push({ questionId: q.id, number: q.number, userAnswer: userAnswer || "(blank)", correctAnswer: correctDisplay, correct });
    });
  });
  results.sort((a, b) => a.number - b.number);
  return { raw, total: results.length, results };
}

function PassageResultsScreen({ attempt, passage, onBack, onRetry }) {
  const resultsById = useMemo(() => {
    const map = {};
    attempt.results.forEach((r) => { map[r.questionId] = r; });
    return map;
  }, [attempt]);
  const pct = Math.round((attempt.raw / attempt.total) * 100);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <button onClick={onBack} className="font-body mb-4 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-300">
        <ChevronLeft className="h-4 w-4" /> Back to passages
      </button>
      <div className="mb-6 rounded-2xl border border-emerald-500/20 bg-gradient-to-br from-emerald-500/10 via-slate-900 to-slate-900 p-6 text-center sm:p-8">
        <div className="font-data mb-2 text-xs uppercase tracking-widest text-emerald-400">{passage.title}</div>
        <div className="font-display text-5xl font-bold text-white">{attempt.raw} / {attempt.total}</div>
        <div className="font-body mt-2 text-sm text-slate-400">{pct}% correct</div>
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="lg:sticky lg:top-20 lg:self-start">
          <PassageReader passage={passage} />
        </div>
        <div>
          {passage.questionGroups.map((g, gi) => (
            <QuestionGroupRenderer key={gi} group={g} answers={attempt.answers} onAnswerChange={() => {}} review resultsById={resultsById} />
          ))}
        </div>
      </div>
      <div className="mt-6">
        <PrimaryButton onClick={onRetry} icon={ArrowRight}>Back to passages</PrimaryButton>
      </div>
    </div>
  );
}

/* ============================================================
   HISTORY / PROGRESS SCREEN
   ============================================================ */
function HistoryScreen({ testAttempts = [], passageAttempts = [], onOpenTestAttempt, onOpenPassageAttempt, onBack }) {
  const avgBand = testAttempts.length ? fmtBand(testAttempts.reduce((s, a) => s + a.band, 0) / testAttempts.length) : "—";
  const trend = useMemo(() => [...testAttempts].reverse().map((a, i) => ({ attempt: i + 1, band: a.band })), [testAttempts]);

  if (testAttempts.length === 0 && passageAttempts.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6">
        <HistoryIcon className="mx-auto mb-4 h-10 w-10 text-slate-700" />
        <h2 className="font-display text-2xl font-bold text-white">No attempts yet</h2>
        <p className="font-body mx-auto mt-2 max-w-md text-sm text-slate-500">
          Complete a full test or a quick passage and your progress will show up here.
        </p>
        <PrimaryButton onClick={onBack} className="mx-auto mt-6" icon={ArrowRight}>Go to full tests</PrimaryButton>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <h1 className="font-display text-3xl font-bold text-white">Your progress</h1>
      <p className="font-body mt-2 text-slate-400">Every attempt, scored and tracked over time.</p>

      <div className="mt-8">
        <div className="font-data mb-3 text-xs uppercase tracking-widest text-emerald-400">Full tests</div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatReadout label="Tests completed" value={`${new Set(testAttempts.map((a) => a.testId)).size}/30`} />
          <StatReadout label="Total attempts" value={testAttempts.length} />
          <StatReadout label="Avg. band" value={avgBand} />
          <StatReadout label="Latest band" value={testAttempts.length ? fmtBand(testAttempts[0].band) : "—"} />
        </div>

        <div className="mt-4 rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="font-body mb-3 text-sm font-semibold text-slate-200">Band trend</div>
          {trend.length > 1 ? (
            <div className="h-40 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trend} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="attempt" stroke="#64748b" fontSize={11} />
                  <YAxis domain={[0, 9]} stroke="#64748b" fontSize={11} />
                  <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }} />
                  <Line type="monotone" dataKey="band" stroke="#34d399" strokeWidth={2.5} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="font-body py-10 text-center text-xs text-slate-600">Complete at least 2 full tests to see a trend.</p>
          )}
        </div>

        {testAttempts.length > 0 ? (
          <div className="mt-4 overflow-hidden rounded-xl border border-slate-800">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-slate-900">
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500">Date</th>
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500">Test</th>
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500">Raw score</th>
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500">Band</th>
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500"></th>
                </tr>
              </thead>
              <tbody>
                {testAttempts.map((a, i) => (
                  <tr key={a.id} className={i % 2 === 0 ? "bg-slate-950" : "bg-slate-900/40"}>
                    <td className="font-data px-4 py-2.5 text-xs text-slate-500">{new Date(a.date).toLocaleDateString()}</td>
                    <td className="font-body px-4 py-2.5 text-slate-200">Test {a.testNumber}</td>
                    <td className="font-data px-4 py-2.5 text-xs text-slate-500">{a.raw}/{a.total}</td>
                    <td className="px-4 py-2.5"><BandPill band={a.band} /></td>
                    <td className="px-4 py-2.5 text-right">
                      <button onClick={() => onOpenTestAttempt(a)} className="font-body text-xs font-medium text-emerald-400 hover:underline">Review</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>

      {passageAttempts.length > 0 ? (
        <div className="mt-10">
          <div className="font-data mb-3 text-xs uppercase tracking-widest text-slate-500">Quick practice</div>
          <div className="overflow-hidden rounded-xl border border-slate-800">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-slate-900">
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500">Date</th>
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500">Passage</th>
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500">Score</th>
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500"></th>
                </tr>
              </thead>
              <tbody>
                {passageAttempts.map((a, i) => {
                  const p = ALL_PASSAGES.find((pp) => pp.id === a.passageId);
                  return (
                    <tr key={a.id} className={i % 2 === 0 ? "bg-slate-950" : "bg-slate-900/40"}>
                      <td className="font-data px-4 py-2.5 text-xs text-slate-500">{new Date(a.date).toLocaleDateString()}</td>
                      <td className="font-body px-4 py-2.5 text-slate-200">{p ? p.title : "—"}</td>
                      <td className="font-data px-4 py-2.5 text-xs text-slate-500">{a.raw}/{a.total}</td>
                      <td className="px-4 py-2.5 text-right">
                        <button onClick={() => onOpenPassageAttempt(a)} className="font-body text-xs font-medium text-emerald-400 hover:underline">Review</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* ============================================================
   HEADER
   ============================================================ */
function Header({ screen, setScreen }) {
  const tabs = [
    { id: "tests", label: "Full Tests", icon: Layers },
    { id: "bank", label: "Quick Practice", icon: Home },
    { id: "history", label: "Progress", icon: HistoryIcon },
  ];
  return (
    <div className="sticky top-0 z-20 border-b border-slate-800 bg-slate-950/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500">
            <Sparkles className="h-4 w-4 text-slate-950" />
          </div>
          <div>
            <div className="font-display text-sm font-bold leading-none text-white">Reading Lab</div>
            <div className="font-data text-xs leading-none text-slate-500">IELTS PRACTICE · ANSWER-KEY SCORED</div>
          </div>
        </div>
        <nav className="flex items-center gap-1">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active =
              screen === t.id ||
              (t.id === "tests" && (screen === "testRunner" || screen === "testResults")) ||
              (t.id === "bank" && (screen === "passageRunner" || screen === "passageResults"));
            return (
              <button
                key={t.id}
                onClick={() => setScreen(t.id)}
                className={`font-body flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                  active ? "bg-slate-800 text-white" : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}

/* ============================================================
   MAIN APP
   ============================================================ */
export default function App() {
  const [screen, setScreen] = useState("tests");

  const [activeTest, setActiveTest] = useState(null);
  const [testAttempts, setTestAttempts] = useState([]);
  const [currentTestAttempt, setCurrentTestAttempt] = useState(null);

  const [activePassage, setActivePassage] = useState(null);
  const [passageAttempts, setPassageAttempts] = useState([]);
  const [currentPassageAttempt, setCurrentPassageAttempt] = useState(null);

  useEffect(() => {
    let mounted = true;
    loadFromStorage(STORAGE_KEY_TESTS).then((a) => { if (mounted) setTestAttempts(a); });
    loadFromStorage(STORAGE_KEY_PASSAGES).then((a) => { if (mounted) setPassageAttempts(a); });
    return () => { mounted = false; };
  }, []);

  function goToTests() {
    setScreen("tests");
    setActiveTest(null);
  }
  function goToBank() {
    setScreen("bank");
    setActivePassage(null);
  }

  function startTest(test) {
    setActiveTest(test);
    setScreen("testRunner");
  }
  function handleTestComplete(attempt) {
    const next = [attempt, ...testAttempts];
    setTestAttempts(next);
    saveToStorage(STORAGE_KEY_TESTS, next);
    setCurrentTestAttempt(attempt);
    setScreen("testResults");
  }
  function openTestAttempt(attempt) {
    const test = READING_TESTS.find((t) => t.id === attempt.testId) || null;
    setActiveTest(test);
    setCurrentTestAttempt(attempt);
    setScreen("testResults");
  }

  function selectPassage(p) {
    setActivePassage(p);
    setScreen("passageRunner");
  }
  function handlePassageSubmit(answers) {
    const graded = gradePassage(activePassage, answers);
    const attempt = {
      id: `rp-${Date.now()}`,
      passageId: activePassage.id,
      date: new Date().toISOString(),
      raw: graded.raw,
      total: graded.total,
      band: rawToBand(Math.round((graded.raw / graded.total) * 40)),
      answers,
      results: graded.results,
    };
    const next = [attempt, ...passageAttempts];
    setPassageAttempts(next);
    saveToStorage(STORAGE_KEY_PASSAGES, next);
    setCurrentPassageAttempt(attempt);
    setScreen("passageResults");
  }
  function openPassageAttempt(attempt) {
    const p = ALL_PASSAGES.find((pp) => pp.id === attempt.passageId) || null;
    setActivePassage(p);
    setCurrentPassageAttempt(attempt);
    setScreen("passageResults");
  }

  function handleNav(s) {
    if (s === "bank") return goToBank();
    if (s === "tests") return goToTests();
    setScreen(s);
  }

  return (
    <div className="min-h-screen bg-slate-950">
      <FontLoader />
      <Header screen={screen} setScreen={handleNav} />

      {screen === "tests" && (
        <TestListScreen testAttempts={testAttempts} onStartTest={startTest} onViewResult={openTestAttempt} />
      )}

      {screen === "testRunner" && activeTest && (
        <TestRunnerScreen key={activeTest.id} test={activeTest} onExit={goToTests} onComplete={handleTestComplete} />
      )}

      {screen === "testResults" && currentTestAttempt && (
        <ReadingResultsScreen
          attempt={currentTestAttempt}
          test={activeTest}
          onBack={goToTests}
          onRetry={goToTests}
          onHistory={() => setScreen("history")}
        />
      )}

      {screen === "bank" && (
        <PassageListScreen passageAttempts={passageAttempts} onSelectPassage={selectPassage} />
      )}

      {screen === "passageRunner" && activePassage && (
        <PassageRunnerScreen key={activePassage.id} passage={activePassage} onBack={goToBank} onSubmit={handlePassageSubmit} />
      )}

      {screen === "passageResults" && currentPassageAttempt && activePassage && (
        <PassageResultsScreen attempt={currentPassageAttempt} passage={activePassage} onBack={goToBank} onRetry={goToBank} />
      )}

      {screen === "history" && (
        <HistoryScreen
          testAttempts={testAttempts}
          passageAttempts={passageAttempts}
          onOpenTestAttempt={openTestAttempt}
          onOpenPassageAttempt={openPassageAttempt}
          onBack={goToTests}
        />
      )}
    </div>
  );
}


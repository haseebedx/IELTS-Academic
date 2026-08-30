import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from "recharts";
import {
  Clock, FileText, MessageSquare, CheckCircle2, Circle, ChevronRight,
  ChevronLeft, ArrowRight, TrendingUp, Award, Target, Zap, X, Check,
  AlertTriangle, BookOpen, Sliders, Type, Link2, Loader2, History as HistoryIcon,
  Home, RefreshCw, Send, Layers, Map as MapIconLucide, Grid as GridIconLucide,
  List, Info, Sparkles, PieChart as PieIconLucide,
} from "lucide-react";

/* ============================================================
   FONTS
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
   DATA: TASK 1 QUESTION BANK (30 questions, 5 per chart type)
   ============================================================ */
const TASK1_QUESTIONS = [
  {
    id: "t1-line-1",
    task: 1,
    type: "line",
    typeLabel: "Line Graph",
    title: "Coffee and Tea Consumption",
    prompt: "The graph below shows the average weekly consumption of coffee and tea per person in a European country between 2000 and 2024. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.",
    breakdown: [
      "Identify the overall trend for each drink — they move in opposite directions",
      "State where the two lines cross, and roughly when",
      "Give specific figures for the start, end, and crossover points",
      "Do not give reasons for the trend — Task 1 only describes, never explains why",
    ],
    chart: {
      kind: "line",
      unit: "cups per week",
      xKey: "year",
      series: [
        { key: "coffee", name: "Coffee", color: "#34d399" },
        { key: "tea", name: "Tea", color: "#fbbf24" },
      ],
      data: [
        { year: 2000, coffee: 3, tea: 8 },
        { year: 2005, coffee: 4, tea: 7 },
        { year: 2010, coffee: 5, tea: 6 },
        { year: 2015, coffee: 7, tea: 5 },
        { year: 2020, coffee: 9, tea: 4 },
        { year: 2024, coffee: 11, tea: 3 },
      ],
    },
  },
  {
    id: "t1-line-2",
    task: 1,
    type: "line",
    typeLabel: "Line Graph",
    title: "Renewable Electricity by Country",
    prompt: "The chart below shows the percentage of electricity generated from renewable sources in three countries between 2005 and 2025.",
    breakdown: [
      "Write an overview naming the country with the highest and the fastest growth",
      "Compare the three countries directly rather than describing each in isolation",
      "Note any period of particularly fast or slow change for any country",
      "Use a range of comparison language — higher than, overtook, the gap narrowed",
    ],
    chart: {
      kind: "line",
      unit: "% of electricity",
      xKey: "year",
      series: [
        { key: "countryA", name: "Country A", color: "#34d399" },
        { key: "countryB", name: "Country B", color: "#fbbf24" },
        { key: "countryC", name: "Country C", color: "#60a5fa" },
      ],
      data: [
        { year: 2005, countryA: 20, countryB: 5, countryC: 45 },
        { year: 2010, countryA: 35, countryB: 8, countryC: 48 },
        { year: 2015, countryA: 50, countryB: 12, countryC: 52 },
        { year: 2020, countryA: 65, countryB: 18, countryC: 58 },
        { year: 2025, countryA: 80, countryB: 25, countryC: 65 },
      ],
    },
  },
  {
    id: "t1-bar-1",
    task: 1,
    type: "bar",
    typeLabel: "Bar Chart",
    title: "Reasons for Working From Home",
    prompt: "The bar chart below shows the main reasons employees gave for working from home in four countries, according to a 2023 survey.",
    breakdown: [
      "Identify the single most common reason across all four countries",
      "Group countries with similar patterns together in your answer",
      "Report the largest difference between any two countries for one reason, with figures",
      "Keep it objective — describe the pattern, don't speculate on causes",
    ],
    chart: {
      kind: "bar",
      unit: "% of respondents",
      xKey: "reason",
      series: [
        { key: "uk", name: "UK", color: "#34d399" },
        { key: "usa", name: "USA", color: "#fbbf24" },
        { key: "india", name: "India", color: "#60a5fa" },
        { key: "australia", name: "Australia", color: "#f472b6" },
      ],
      data: [
        { reason: "Commute time", uk: 45, usa: 38, india: 30, australia: 50 },
        { reason: "Childcare", uk: 30, usa: 25, india: 40, australia: 20 },
        { reason: "Cost savings", uk: 15, usa: 20, india: 10, australia: 18 },
        { reason: "Productivity", uk: 10, usa: 17, india: 20, australia: 12 },
      ],
    },
  },
  {
    id: "t1-bar-2",
    task: 1,
    type: "bar",
    typeLabel: "Bar Chart",
    title: "Household Waste Recycled by Material",
    prompt: "The chart below shows the percentage of household waste that was recycled, by material type, in a city in 2010 and 2024.",
    breakdown: [
      "Write an overview of the general change across all materials",
      "Identify which material improved the most and which improved the least",
      "Compare 2010 to 2024 for at least three materials, using figures",
      "Select the most significant figures — don't just list every single number",
    ],
    chart: {
      kind: "bar",
      unit: "% recycled",
      xKey: "material",
      series: [
        { key: "y2010", name: "2010", color: "#64748b" },
        { key: "y2024", name: "2024", color: "#34d399" },
      ],
      data: [
        { material: "Paper", y2010: 55, y2024: 78 },
        { material: "Glass", y2010: 60, y2024: 82 },
        { material: "Plastic", y2010: 20, y2024: 55 },
        { material: "Metal", y2010: 45, y2024: 70 },
        { material: "Organic", y2010: 10, y2024: 40 },
      ],
    },
  },
  {
    id: "t1-pie-1",
    task: 1,
    type: "pie",
    typeLabel: "Pie Chart",
    title: "Household Spending, 1995 vs 2025",
    prompt: "The two pie charts below show the average household spending in a country in 1995 and 2025.",
    breakdown: [
      "State the single biggest change between the two years first",
      "Identify which category grew the most and which shrank the most",
      "Compare at least three categories directly across the two charts",
      "Double check your reported figures roughly total 100% for each year",
    ],
    chart: {
      kind: "pie",
      unit: "% of spending",
      datasets: [
        {
          label: "1995",
          data: [
            { name: "Food", value: 35, color: "#34d399" },
            { name: "Housing", value: 20, color: "#fbbf24" },
            { name: "Transport", value: 15, color: "#60a5fa" },
            { name: "Leisure", value: 10, color: "#f472b6" },
            { name: "Other", value: 20, color: "#94a3b8" },
          ],
        },
        {
          label: "2025",
          data: [
            { name: "Food", value: 20, color: "#34d399" },
            { name: "Housing", value: 32, color: "#fbbf24" },
            { name: "Transport", value: 12, color: "#60a5fa" },
            { name: "Leisure", value: 18, color: "#f472b6" },
            { name: "Other", value: 18, color: "#94a3b8" },
          ],
        },
      ],
    },
  },
  {
    id: "t1-pie-2",
    task: 1,
    type: "pie",
    typeLabel: "Pie Chart",
    title: "University Degrees Awarded",
    prompt: "The chart below shows the proportion of university degrees awarded in four subject areas in one country in 2024.",
    breakdown: [
      "Identify the largest and smallest segments first",
      "Group similarly-sized segments together where that's useful",
      "Use approximate proportions (just over a third, roughly a fifth) not only raw numbers",
      "A single pie chart needs no time-trend overview — focus on comparison instead",
    ],
    chart: {
      kind: "pie",
      unit: "% of degrees",
      datasets: [
        {
          label: "2024",
          data: [
            { name: "STEM", value: 38, color: "#34d399" },
            { name: "Business", value: 24, color: "#fbbf24" },
            { name: "Arts & Humanities", value: 18, color: "#60a5fa" },
            { name: "Social Sciences", value: 20, color: "#f472b6" },
          ],
        },
      ],
    },
  },
  {
    id: "t1-table-1",
    task: 1,
    type: "table",
    typeLabel: "Table",
    title: "Life Expectancy and Population",
    prompt: "The table below shows population and average life expectancy in five countries in 2024.",
    breakdown: [
      "Decide which 2–3 figures are the most striking, not all ten of them",
      "Look for a relationship between the two columns, if one exists",
      "Group countries into rough bands — highest, middle, lowest",
      "A single table has no time trend — describe relationships and comparisons instead",
    ],
    chart: {
      kind: "table",
      columns: ["Country", "Population (millions)", "Life expectancy (years)"],
      rows: [
        ["Country A", "25", "82"],
        ["Country B", "210", "71"],
        ["Country C", "68", "79"],
        ["Country D", "8", "84"],
        ["Country E", "145", "68"],
      ],
    },
  },
  {
    id: "t1-table-2",
    task: 1,
    type: "table",
    typeLabel: "Table",
    title: "Public Transport Usage by City",
    prompt: "The table below shows the percentage of commuters using public transport in four cities in 2000, 2012 and 2024.",
    breakdown: [
      "This table does show a trend over time — treat it like a line graph in words",
      "Identify which city changed the most and which changed the least",
      "Note any city that went against the general direction of change",
      "Give an overview sentence before diving into individual figures",
    ],
    chart: {
      kind: "table",
      columns: ["City", "2000", "2012", "2024"],
      rows: [
        ["City A", "25%", "38%", "52%"],
        ["City B", "60%", "62%", "65%"],
        ["City C", "10%", "22%", "40%"],
        ["City D", "45%", "40%", "33%"],
      ],
    },
  },
  {
    id: "t1-process-1",
    task: 1,
    type: "process",
    typeLabel: "Process Diagram",
    title: "How Orange Juice Is Produced",
    prompt: "The diagram below shows the process by which orange juice is produced and packaged for sale.",
    breakdown: [
      "Identify the clear start and end points of the process",
      "Use sequencing language — first, next, after this, finally",
      "Use the passive voice throughout, since a process, not a person, is the focus",
      "Include every step shown and don't invent steps that aren't there",
    ],
    chart: {
      kind: "process",
      steps: [
        "Oranges harvested from the orchard",
        "Oranges washed and sorted by size",
        "Oranges squeezed by mechanical press",
        "Juice pasteurised — heated, then rapidly cooled",
        "Juice packaged into cartons",
        "Cartons refrigerated and distributed to shops",
      ],
    },
  },
  {
    id: "t1-process-2",
    task: 1,
    type: "process",
    typeLabel: "Process Diagram",
    title: "Recycling Process for Plastic Bottles",
    prompt: "The diagram below shows how plastic bottles are recycled.",
    breakdown: [
      "This is a cyclical process — decide where you'll treat as the 'start'",
      "Group steps into clear stages: collection, processing, output",
      "Use a mix of sequencing words, not just 'then' for every step",
      "State the total number of stages in your overview sentence",
    ],
    chart: {
      kind: "process",
      steps: [
        "Bottles collected from household recycling bins",
        "Bottles transported to sorting facility",
        "Bottles sorted by plastic type and colour",
        "Bottles shredded into small flakes",
        "Flakes washed and melted",
        "Melted plastic formed into pellets for reuse",
      ],
    },
  },
  {
    id: "t1-map-1",
    task: 1,
    type: "map",
    typeLabel: "Map",
    title: "Town Centre Redevelopment",
    prompt: "The maps below show the centre of a small town in 1995 and the same area today.",
    breakdown: [
      "Describe changes, not just what's present in each map separately",
      "Use location language — opposite, adjacent to, in the north of",
      "Note anything that stayed the same, not only what changed",
      "Group your changes logically — new buildings, then green space, then infrastructure",
    ],
    chart: {
      kind: "map",
      before: "1995",
      after: "Today",
      changes: [
        "Old cinema replaced by a shopping mall",
        "Car park converted into a public park",
        "New road bridge added over the river",
        "Residential area expanded to the north",
        "Original town hall preserved unchanged",
      ],
    },
  },
  {
    id: "t1-map-2",
    task: 1,
    type: "map",
    typeLabel: "Map",
    title: "Proposed Changes to a University Campus",
    prompt: "The maps below show a university campus now and proposed changes for 2030.",
    breakdown: [
      "This is a future plan, not a past change — use 'will be' language throughout",
      "Describe location precisely relative to existing landmarks",
      "Separate additions, removals, and relocations clearly in your answer",
      "Give an overview of the general direction of change",
    ],
    chart: {
      kind: "map",
      before: "Now",
      after: "Proposed 2030",
      changes: [
        "New library to be built beside the existing science block",
        "Old sports hall to be demolished",
        "New student accommodation on the site of the car park",
        "Car park to be relocated to the east edge of campus",
        "A new pedestrian-only plaza in the centre of campus",
      ],
    },
  },
  {
    id: "t1-line-3",
    task: 1,
    type: "line",
    typeLabel: "Line Graph",
    title: "Smartphone Ownership by Age Group",
    prompt: "The graph below shows the percentage of people in three age groups who owned a smartphone between 2010 and 2025.",
    breakdown: [
      "Write an overview identifying which age group grew the fastest",
      "Note that all three groups converge toward high ownership by the end",
      "Compare the starting gap in 2010 to the ending gap in 2025",
      "Use a range of comparatives — higher than, overtook, the gap narrowed",
    ],
    chart: {
      kind: "line",
      unit: "% owning a smartphone",
      xKey: "year",
      series: [
        { key: "teens", name: "13–19 years", color: "#34d399" },
        { key: "adults", name: "20–59 years", color: "#fbbf24" },
        { key: "seniors", name: "60+ years", color: "#60a5fa" },
      ],
      data: [
        { year: 2010, teens: 15, adults: 10, seniors: 2 },
        { year: 2013, teens: 45, adults: 35, seniors: 8 },
        { year: 2016, teens: 70, adults: 60, seniors: 18 },
        { year: 2019, teens: 85, adults: 78, seniors: 32 },
        { year: 2022, teens: 92, adults: 88, seniors: 50 },
        { year: 2025, teens: 95, adults: 93, seniors: 68 },
      ],
    },
  },
  {
    id: "t1-line-4",
    task: 1,
    type: "line",
    typeLabel: "Line Graph",
    title: "Newspaper and Online News Readership",
    prompt: "The graph below shows the percentage of adults who read news via print newspapers and via online sources in one country between 2005 and 2025.",
    breakdown: [
      "State clearly which format was more popular at the start, and which at the end",
      "Identify approximately when the two lines crossed",
      "Give specific figures for the beginning, the crossover, and the end points",
      "Do not speculate about why reading habits changed — describe only",
    ],
    chart: {
      kind: "line",
      unit: "% of adults",
      xKey: "year",
      series: [
        { key: "newspaper", name: "Print newspaper", color: "#34d399" },
        { key: "online", name: "Online", color: "#fbbf24" },
      ],
      data: [
        { year: 2005, newspaper: 65, online: 10 },
        { year: 2009, newspaper: 55, online: 22 },
        { year: 2013, newspaper: 42, online: 38 },
        { year: 2017, newspaper: 28, online: 55 },
        { year: 2021, newspaper: 18, online: 70 },
        { year: 2025, newspaper: 10, online: 85 },
      ],
    },
  },
  {
    id: "t1-line-5",
    task: 1,
    type: "line",
    typeLabel: "Line Graph",
    title: "Average House Prices in Three Cities",
    prompt: "The graph below shows average house prices, in thousands of dollars, in three cities between 2000 and 2024.",
    breakdown: [
      "Identify which city had the highest prices throughout, and which grew the most",
      "Compare the three cities at more than one point in time, not just the end",
      "Note any period where growth clearly accelerated or slowed for any city",
      "Use precise figures rather than vague phrases like 'a lot more'",
    ],
    chart: {
      kind: "line",
      unit: "$000s",
      xKey: "year",
      series: [
        { key: "cityA", name: "City A", color: "#34d399" },
        { key: "cityB", name: "City B", color: "#fbbf24" },
        { key: "cityC", name: "City C", color: "#60a5fa" },
      ],
      data: [
        { year: 2000, cityA: 120, cityB: 90, cityC: 150 },
        { year: 2006, cityA: 180, cityB: 130, cityC: 240 },
        { year: 2012, cityA: 210, cityB: 150, cityC: 260 },
        { year: 2018, cityA: 320, cityB: 210, cityC: 340 },
        { year: 2024, cityA: 480, cityB: 290, cityC: 410 },
      ],
    },
  },
  {
    id: "t1-bar-3",
    task: 1,
    type: "bar",
    typeLabel: "Bar Chart",
    title: "Average Daily Screen Time by Device",
    prompt: "The chart below shows the average time people spent on different devices per day in 2015 and in 2024.",
    breakdown: [
      "Write an overview of which devices gained screen time and which lost it",
      "Compare 2015 to 2024 for at least three devices, using figures",
      "Identify the device with the single biggest change",
      "Use accurate comparative structures — rose from X to Y hours",
    ],
    chart: {
      kind: "bar",
      unit: "hours per day",
      xKey: "device",
      series: [
        { key: "y2015", name: "2015", color: "#64748b" },
        { key: "y2024", name: "2024", color: "#34d399" },
      ],
      data: [
        { device: "Smartphone", y2015: 1.5, y2024: 3.5 },
        { device: "Laptop", y2015: 2.0, y2024: 2.5 },
        { device: "TV", y2015: 2.8, y2024: 1.8 },
        { device: "Tablet", y2015: 1.0, y2024: 1.5 },
      ],
    },
  },
  {
    id: "t1-bar-4",
    task: 1,
    type: "bar",
    typeLabel: "Bar Chart",
    title: "Main Sources of Protein Consumption",
    prompt: "The bar chart below shows the main sources of protein in the average diet in four countries.",
    breakdown: [
      "Identify the single most common protein source across all four countries",
      "Group countries with a similar protein pattern together in your answer",
      "State the largest difference between any two countries for one source, with figures",
      "Describe the data only — don't explain the cultural or economic reasons behind it",
    ],
    chart: {
      kind: "bar",
      unit: "% of protein intake",
      xKey: "source",
      series: [
        { key: "countryA", name: "Country A", color: "#34d399" },
        { key: "countryB", name: "Country B", color: "#fbbf24" },
        { key: "countryC", name: "Country C", color: "#60a5fa" },
        { key: "countryD", name: "Country D", color: "#f472b6" },
      ],
      data: [
        { source: "Meat", countryA: 55, countryB: 25, countryC: 15, countryD: 45 },
        { source: "Fish", countryA: 10, countryB: 40, countryC: 10, countryD: 12 },
        { source: "Plant-based", countryA: 15, countryB: 20, countryC: 55, countryD: 18 },
        { source: "Dairy", countryA: 20, countryB: 15, countryC: 20, countryD: 25 },
      ],
    },
  },
  {
    id: "t1-bar-5",
    task: 1,
    type: "bar",
    typeLabel: "Bar Chart",
    title: "Government Education Spending",
    prompt: "The chart below shows government spending on education as a percentage of the national budget in five countries in 2000 and 2024.",
    breakdown: [
      "Write an overview of the general direction of change across countries",
      "Identify which country increased spending the most and which decreased",
      "Compare at least three countries directly, using figures",
      "Select the most notable comparisons rather than listing every country equally",
    ],
    chart: {
      kind: "bar",
      unit: "% of national budget",
      xKey: "country",
      series: [
        { key: "y2000", name: "2000", color: "#64748b" },
        { key: "y2024", name: "2024", color: "#34d399" },
      ],
      data: [
        { country: "Country A", y2000: 12, y2024: 16 },
        { country: "Country B", y2000: 18, y2024: 17 },
        { country: "Country C", y2000: 9, y2024: 14 },
        { country: "Country D", y2000: 15, y2024: 15 },
        { country: "Country E", y2000: 20, y2024: 25 },
      ],
    },
  },
  {
    id: "t1-pie-3",
    task: 1,
    type: "pie",
    typeLabel: "Pie Chart",
    title: "Household Energy Consumption by Use",
    prompt: "The chart below shows the breakdown of household energy consumption by use in a typical home in 2024.",
    breakdown: [
      "Identify the largest and smallest categories of energy use",
      "Group smaller categories together where that simplifies your answer",
      "Use proportions (nearly half, under a tenth) alongside the percentages",
      "A single pie chart needs no time-trend overview — focus on the breakdown itself",
    ],
    chart: {
      kind: "pie",
      unit: "% of energy use",
      datasets: [
        {
          label: "2024",
          data: [
            { name: "Heating", value: 42, color: "#34d399" },
            { name: "Water heating", value: 18, color: "#fbbf24" },
            { name: "Appliances", value: 20, color: "#60a5fa" },
            { name: "Electronics", value: 12, color: "#f472b6" },
            { name: "Lighting", value: 8, color: "#94a3b8" },
          ],
        },
      ],
    },
  },
  {
    id: "t1-pie-4",
    task: 1,
    type: "pie",
    typeLabel: "Pie Chart",
    title: "How College Students Spend a Weekday",
    prompt: "The chart below shows how college students spend their time on an average weekday.",
    breakdown: [
      "Identify the single largest use of time in the day",
      "Group related categories sensibly in your description",
      "Use fractions or proportions naturally — a third of the day, one in five hours",
      "Keep the description purely factual, without judging how time is spent",
    ],
    chart: {
      kind: "pie",
      unit: "% of the day",
      datasets: [
        {
          label: "Weekday",
          data: [
            { name: "Sleep", value: 33, color: "#34d399" },
            { name: "Classes & study", value: 25, color: "#fbbf24" },
            { name: "Leisure & socialising", value: 20, color: "#60a5fa" },
            { name: "Part-time work", value: 12, color: "#f472b6" },
            { name: "Commuting", value: 10, color: "#94a3b8" },
          ],
        },
      ],
    },
  },
  {
    id: "t1-pie-5",
    task: 1,
    type: "pie",
    typeLabel: "Pie Chart",
    title: "Method of Travel to Work: Urban vs Rural",
    prompt: "The charts below show the method of travel to work for people living in urban and rural areas of one country.",
    breakdown: [
      "State the single biggest difference between urban and rural travel habits",
      "Compare the same category (e.g. car use) across both charts directly",
      "Identify which method is most common in each setting",
      "Make sure both sets of proportions are reported, not just one",
    ],
    chart: {
      kind: "pie",
      unit: "% of commuters",
      datasets: [
        {
          label: "Urban",
          data: [
            { name: "Car", value: 35, color: "#34d399" },
            { name: "Public transport", value: 40, color: "#fbbf24" },
            { name: "Walking / cycling", value: 20, color: "#60a5fa" },
            { name: "Other", value: 5, color: "#94a3b8" },
          ],
        },
        {
          label: "Rural",
          data: [
            { name: "Car", value: 70, color: "#34d399" },
            { name: "Public transport", value: 10, color: "#fbbf24" },
            { name: "Walking / cycling", value: 12, color: "#60a5fa" },
            { name: "Other", value: 8, color: "#94a3b8" },
          ],
        },
      ],
    },
  },
  {
    id: "t1-table-3",
    task: 1,
    type: "table",
    typeLabel: "Table",
    title: "Internet Access and Average Income",
    prompt: "The table below shows the percentage of internet access and average annual income in six countries in 2024.",
    breakdown: [
      "Look for a relationship between internet access and income across the six countries",
      "Identify the country with the highest and lowest values in each column",
      "Group countries into rough high / middle / low bands for clarity",
      "State the relationship you notice, if any, as part of your overview",
    ],
    chart: {
      kind: "table",
      columns: ["Country", "Internet access (%)", "Average annual income (USD)"],
      rows: [
        ["Country A", "95%", "$52,000"],
        ["Country B", "60%", "$18,000"],
        ["Country C", "88%", "$41,000"],
        ["Country D", "35%", "$9,000"],
        ["Country E", "78%", "$28,000"],
        ["Country F", "20%", "$5,000"],
      ],
    },
  },
  {
    id: "t1-table-4",
    task: 1,
    type: "table",
    typeLabel: "Table",
    title: "Tourist Arrivals by Country",
    prompt: "The table below shows the number of tourist arrivals, in millions, in four countries in 2015, 2020 and 2024.",
    breakdown: [
      "This table shows change over time — treat it like a line graph in words",
      "Note the fall in 2020 and whether each country recovered by 2024",
      "Identify which country had the largest and smallest overall change",
      "Give an overview sentence before diving into individual country figures",
    ],
    chart: {
      kind: "table",
      columns: ["Country", "2015", "2020", "2024"],
      rows: [
        ["Country A", "40m", "8m", "48m"],
        ["Country B", "25m", "5m", "30m"],
        ["Country C", "60m", "12m", "70m"],
        ["Country D", "15m", "3m", "20m"],
      ],
    },
  },
  {
    id: "t1-table-5",
    task: 1,
    type: "table",
    typeLabel: "Table",
    title: "Tuition Fees and Graduate Starting Salary",
    prompt: "The table below shows average annual university tuition fees and average graduate starting salary by field of study.",
    breakdown: [
      "Look for a relationship between tuition fees and starting salary across fields",
      "Identify the field with the highest and lowest figures in each column",
      "Note any field that doesn't fit the general pattern",
      "Compare at least three fields directly, using both figures together",
    ],
    chart: {
      kind: "table",
      columns: ["Field of study", "Annual tuition (USD)", "Average starting salary (USD)"],
      rows: [
        ["Engineering", "$12,000", "$58,000"],
        ["Medicine", "$25,000", "$65,000"],
        ["Arts", "$8,000", "$34,000"],
        ["Business", "$15,000", "$48,000"],
        ["Education", "$7,000", "$36,000"],
      ],
    },
  },
  {
    id: "t1-process-3",
    task: 1,
    type: "process",
    typeLabel: "Process Diagram",
    title: "How Bread Is Made",
    prompt: "The diagram below shows the process by which bread is made in a commercial bakery.",
    breakdown: [
      "Identify the clear start and end points of the process",
      "Use sequencing language throughout — first, once this is done, finally",
      "Use the passive voice, since the process is the focus, not the baker",
      "Don't omit or reorder any of the steps shown",
    ],
    chart: {
      kind: "process",
      steps: [
        "Flour, water, yeast and salt mixed into dough",
        "Dough kneaded to develop gluten",
        "Dough left to rise in a warm place (proofing)",
        "Dough shaped into loaves",
        "Loaves baked in a hot oven",
        "Bread cooled before packaging",
      ],
    },
  },
  {
    id: "t1-process-4",
    task: 1,
    type: "process",
    typeLabel: "Process Diagram",
    title: "The Water Treatment Process",
    prompt: "The diagram below shows how water is treated before it is supplied to homes.",
    breakdown: [
      "Identify the start point (raw water source) and end point (distribution)",
      "Group the steps into clear stages — collection, treatment, distribution",
      "Use a range of sequencing language, not only 'then' every time",
      "State the total number of stages in your overview sentence",
    ],
    chart: {
      kind: "process",
      steps: [
        "Raw water collected from a river or reservoir",
        "Water passed through screens to remove debris",
        "Chemicals added to remove impurities (coagulation)",
        "Water filtered through sand and gravel layers",
        "Water disinfected with chlorine",
        "Treated water stored and distributed to homes",
      ],
    },
  },
  {
    id: "t1-process-5",
    task: 1,
    type: "process",
    typeLabel: "Process Diagram",
    title: "How a Book Is Published",
    prompt: "The diagram below shows the process a book goes through, from manuscript to being sold in shops.",
    breakdown: [
      "Identify the start and end points of the process clearly",
      "Use the passive voice, since a process is described, not a person's actions",
      "Use sequencing language to connect each stage clearly",
      "Include every step shown, in the correct order",
    ],
    chart: {
      kind: "process",
      steps: [
        "Author submits manuscript to a publisher",
        "Manuscript reviewed and edited",
        "Book designed and typeset",
        "Proof copy checked for errors",
        "Book printed and bound",
        "Finished copies distributed to shops",
      ],
    },
  },
  {
    id: "t1-map-3",
    task: 1,
    type: "map",
    typeLabel: "Map",
    title: "Coastal Harbour Redevelopment",
    prompt: "The maps below show a coastal harbour area in 1980 and the same area today.",
    breakdown: [
      "Describe changes between the two periods, not just what each map shows separately",
      "Use location language — along, in place of, at the edge of",
      "Note what was retained as well as what changed",
      "Group your changes logically — new buildings, then leisure space, then infrastructure",
    ],
    chart: {
      kind: "map",
      before: "1980",
      after: "Today",
      changes: [
        "Old warehouses replaced by apartment blocks",
        "New marina built for private boats",
        "Pedestrian promenade added along the waterfront",
        "Working fishing dock retained in its original location",
        "Car park reduced in size to make room for housing",
      ],
    },
  },
  {
    id: "t1-map-4",
    task: 1,
    type: "map",
    typeLabel: "Map",
    title: "Village Changes Over 30 Years",
    prompt: "The maps below show a village in 1994 and the same village in 2024.",
    breakdown: [
      "Describe what changed and, importantly, what stayed the same",
      "Use precise location language relative to existing landmarks",
      "Group changes logically rather than listing them in a random order",
      "Give an overview sentence about the general direction of development",
    ],
    chart: {
      kind: "map",
      before: "1994",
      after: "2024",
      changes: [
        "Farmland converted into a new housing estate",
        "New primary school built at the edge of the village",
        "Old railway line converted into a cycle path",
        "Village pond filled in and replaced with a car park",
        "Original church preserved unchanged",
      ],
    },
  },
  {
    id: "t1-map-5",
    task: 1,
    type: "map",
    typeLabel: "Map",
    title: "Proposed Changes to a City Park",
    prompt: "The maps below show a city park now and proposed changes to the same park.",
    breakdown: [
      "This is a proposed future plan — use 'will be' language throughout",
      "Describe each change's location relative to existing features",
      "Separate additions, removals, and relocations clearly in your answer",
      "Give an overview of the general direction of the proposed changes",
    ],
    chart: {
      kind: "map",
      before: "Current layout",
      after: "Proposed layout",
      changes: [
        "Children's playground to be relocated further from the road",
        "Lake to be expanded, with a walking path added around it",
        "Existing car park to be removed to create more green space",
        "New café and seating area to be added near the entrance",
        "Original rose garden to remain unchanged",
      ],
    },
  },
];

/* ============================================================
   DATA: TASK 2 QUESTION BANK (30 questions, 6 per essay type)
   ============================================================ */
const OPINION_BREAKDOWN = [
  "State your position clearly in the introduction",
  "Keep the same position all the way through — never switch sides",
  "Develop each reason with at least one specific example",
  "Acknowledge the opposing view briefly, but don't let it take over your answer",
];
const DISCUSSION_BREAKDOWN = [
  "Give genuinely equal space to both views, even if you favour one",
  "Use one clear body paragraph per view",
  "State your own opinion clearly, usually in the conclusion",
  "Explain why each view makes sense — don't just describe both sides",
];
const ADVDIS_BREAKDOWN = [
  "Cover both advantages AND disadvantages — don't lean entirely to one side",
  "One body paragraph per side keeps your structure clear",
  "If asked whether one outweighs the other, answer that directly",
  "Use specific, concrete examples rather than abstract claims",
];
const PROBSOL_BREAKDOWN = [
  "Choose 1–2 causes and develop them fully, rather than listing many briefly",
  "Match each solution to a cause you raised, where possible",
  "Keep causes and solutions in separate, clearly organised paragraphs",
  "Be specific about who should act — governments, individuals, or companies",
];
const TWOPART_BREAKDOWN = [
  "Identify and answer both distinct questions — don't merge them into one",
  "Give roughly equal attention to each question, usually one per body paragraph",
  "Make sure your two answers connect logically to each other",
  "State a clear opinion even within a two-part factual question",
];

const TASK2_QUESTIONS = [
  { id: "t2-op-1", task: 2, type: "opinion", typeLabel: "Opinion", title: "Compulsory Community Service", prompt: "Some people believe that unpaid community service should be a compulsory part of every school's curriculum. To what extent do you agree or disagree?", breakdown: OPINION_BREAKDOWN },
  { id: "t2-op-2", task: 2, type: "opinion", typeLabel: "Opinion", title: "Punishing Teenage Crime", prompt: "In many countries, the amount of crime committed by teenagers is increasing. Some people believe that harsher punishment is the only solution. To what extent do you agree or disagree?", breakdown: OPINION_BREAKDOWN },
  { id: "t2-op-3", task: 2, type: "opinion", typeLabel: "Opinion", title: "Social Media's Impact", prompt: "Many people believe that social media has done more harm than good to society. To what extent do you agree or disagree?", breakdown: OPINION_BREAKDOWN },
  { id: "t2-op-4", task: 2, type: "opinion", typeLabel: "Opinion", title: "Public Transport Over Roads", prompt: "Some people think that governments should invest more money in public transport rather than building new roads. To what extent do you agree or disagree?", breakdown: OPINION_BREAKDOWN },

  { id: "t2-disc-1", task: 2, type: "discussion", typeLabel: "Discussion", title: "Reducing Crime", prompt: "Some people think that the best way to reduce crime is to give longer prison sentences. Others believe there are more effective ways to reduce crime. Discuss both views and give your own opinion.", breakdown: DISCUSSION_BREAKDOWN },
  { id: "t2-disc-2", task: 2, type: "discussion", typeLabel: "Discussion", title: "Learning a Foreign Language Early", prompt: "Some people believe that children should begin learning a foreign language as soon as they start school, while others think children should focus on their first language first. Discuss both views and give your own opinion.", breakdown: DISCUSSION_BREAKDOWN },
  { id: "t2-disc-3", task: 2, type: "discussion", typeLabel: "Discussion", title: "Solving Unemployment", prompt: "Some people think that unemployment is best solved by creating more jobs, while others believe better education and training is a more effective solution. Discuss both views and give your own opinion.", breakdown: DISCUSSION_BREAKDOWN },
  { id: "t2-disc-4", task: 2, type: "discussion", typeLabel: "Discussion", title: "Free Healthcare", prompt: "Some people believe that the government should provide free healthcare for everyone, while others think individuals should pay for their own healthcare. Discuss both views and give your own opinion.", breakdown: DISCUSSION_BREAKDOWN },

  { id: "t2-adv-1", task: 2, type: "advdis", typeLabel: "Advantages / Disadvantages", title: "Remote Work", prompt: "More and more people are choosing to work remotely instead of commuting to an office. What are the advantages and disadvantages of this trend?", breakdown: ADVDIS_BREAKDOWN },
  { id: "t2-adv-2", task: 2, type: "advdis", typeLabel: "Advantages / Disadvantages", title: "Online Shopping", prompt: "An increasing number of people are choosing to buy goods online rather than in physical shops. What are the advantages and disadvantages of this development?", breakdown: ADVDIS_BREAKDOWN },
  { id: "t2-adv-3", task: 2, type: "advdis", typeLabel: "Advantages / Disadvantages", title: "Fully Online Degrees", prompt: "Some universities now offer degree courses entirely online instead of in person. What are the advantages and disadvantages of this approach to higher education?", breakdown: ADVDIS_BREAKDOWN },
  { id: "t2-adv-4", task: 2, type: "advdis", typeLabel: "Advantages / Disadvantages", title: "Automation and AI at Work", prompt: "Many countries are investing heavily in automation and artificial intelligence in the workplace. What are the advantages and disadvantages of this trend?", breakdown: ADVDIS_BREAKDOWN },

  { id: "t2-prob-1", task: 2, type: "probsol", typeLabel: "Problem / Solution", title: "Traffic Congestion", prompt: "In many big cities, traffic congestion has become a serious problem. What are the causes of this problem, and what measures could be taken to solve it?", breakdown: PROBSOL_BREAKDOWN },
  { id: "t2-prob-2", task: 2, type: "probsol", typeLabel: "Problem / Solution", title: "Childhood Obesity", prompt: "Obesity rates among children are rising in many countries. What are the causes of this problem, and what solutions can be suggested?", breakdown: PROBSOL_BREAKDOWN },
  { id: "t2-prob-3", task: 2, type: "probsol", typeLabel: "Problem / Solution", title: "Graduate Unemployment", prompt: "Many young people today struggle to find stable, well-paid jobs after graduating from university. What are the reasons for this, and what could be done to address it?", breakdown: PROBSOL_BREAKDOWN },
  { id: "t2-prob-4", task: 2, type: "probsol", typeLabel: "Problem / Solution", title: "Air Pollution", prompt: "Air pollution has become a major problem in many large cities around the world. What are the causes of this, and what actions can be taken to reduce it?", breakdown: PROBSOL_BREAKDOWN },

  { id: "t2-two-1", task: 2, type: "twopart", typeLabel: "Two-Part Question", title: "Fear of Change", prompt: "Some people prefer to spend their lives doing the same things and avoiding change. Others think that change is always a good thing. Why do some people dislike change? Is change always a positive thing?", breakdown: TWOPART_BREAKDOWN },
  { id: "t2-two-2", task: 2, type: "twopart", typeLabel: "Two-Part Question", title: "Adults Living With Parents", prompt: "In some countries, young people are choosing to live with their parents for longer before moving out. Why is this happening? Is this a positive or negative development?", breakdown: TWOPART_BREAKDOWN },
  { id: "t2-two-3", task: 2, type: "twopart", typeLabel: "Two-Part Question", title: "Hard Work vs Luck", prompt: "Many people believe that success in life comes from hard work, while others believe it depends more on luck and circumstances beyond a person's control. What do you think leads to success, and why?", breakdown: TWOPART_BREAKDOWN },
  { id: "t2-two-4", task: 2, type: "twopart", typeLabel: "Two-Part Question", title: "Reduced Working Hours", prompt: "Some people think that governments should reduce working hours for all employees. What might be the reasons for this? Do you think this would be a positive or negative change?", breakdown: TWOPART_BREAKDOWN },

  { id: "t2-op-5", task: 2, type: "opinion", typeLabel: "Opinion", title: "Celebrities as Role Models", prompt: "Some people believe that celebrities have a responsibility to be positive role models for their fans. To what extent do you agree or disagree?", breakdown: OPINION_BREAKDOWN },
  { id: "t2-op-6", task: 2, type: "opinion", typeLabel: "Opinion", title: "Keeping Animals in Zoos", prompt: "Some people believe that keeping animals in zoos is cruel and that zoos should be banned. To what extent do you agree or disagree?", breakdown: OPINION_BREAKDOWN },

  { id: "t2-disc-5", task: 2, type: "discussion", typeLabel: "Discussion", title: "Funding the Arts", prompt: "Some people think that governments should fund the arts, such as music and theatre, while others believe this money should be spent on other public services. Discuss both views and give your own opinion.", breakdown: DISCUSSION_BREAKDOWN },
  { id: "t2-disc-6", task: 2, type: "discussion", typeLabel: "Discussion", title: "Exams vs Continuous Assessment", prompt: "Some people believe that examinations are the best way to assess a student's ability, while others think that continuous assessment throughout a course is more effective. Discuss both views and give your own opinion.", breakdown: DISCUSSION_BREAKDOWN },

  { id: "t2-adv-5", task: 2, type: "advdis", typeLabel: "Advantages / Disadvantages", title: "Growth in Tourism", prompt: "Many countries are seeing a significant rise in tourism. What are the advantages and disadvantages of this growth in the tourism industry?", breakdown: ADVDIS_BREAKDOWN },
  { id: "t2-adv-6", task: 2, type: "advdis", typeLabel: "Advantages / Disadvantages", title: "Rise of Vegetarian and Vegan Diets", prompt: "More people are choosing to follow a vegetarian or vegan diet than in the past. What are the advantages and disadvantages of this dietary trend?", breakdown: ADVDIS_BREAKDOWN },

  { id: "t2-prob-5", task: 2, type: "probsol", typeLabel: "Problem / Solution", title: "The Wealth Gap", prompt: "In many countries, the gap between the rich and the poor continues to widen. What are the causes of this problem, and what steps can be taken to address it?", breakdown: PROBSOL_BREAKDOWN },
  { id: "t2-prob-6", task: 2, type: "probsol", typeLabel: "Problem / Solution", title: "Species Extinction", prompt: "Many species of plants and animals are facing extinction due to human activity. What are the causes of this problem, and what can be done to solve it?", breakdown: PROBSOL_BREAKDOWN },

  { id: "t2-two-5", task: 2, type: "twopart", typeLabel: "Two-Part Question", title: "Increasing Life Expectancy", prompt: "In many countries, people are living longer than in the past. Why is this happening? What problems might this cause for society?", breakdown: TWOPART_BREAKDOWN },
  { id: "t2-two-6", task: 2, type: "twopart", typeLabel: "Two-Part Question", title: "Starting a Business", prompt: "Some people choose to start their own business rather than work for an employer. Why might someone choose this path? Is this a positive or negative choice for the economy?", breakdown: TWOPART_BREAKDOWN },
];

const ALL_QUESTIONS = [...TASK1_QUESTIONS, ...TASK2_QUESTIONS];

const TASK1_TYPE_META = {
  line: { label: "Line Graph", icon: TrendingUp },
  bar: { label: "Bar Chart", icon: Layers },
  pie: { label: "Pie Chart", icon: PieIconLucide },
  table: { label: "Table", icon: GridIconLucide },
  process: { label: "Process", icon: RefreshCw },
  map: { label: "Map", icon: MapIconLucide },
};
const TASK2_TYPE_META = {
  opinion: { label: "Opinion" },
  discussion: { label: "Discussion" },
  advdis: { label: "Adv / Dis" },
  probsol: { label: "Problem / Solution" },
  twopart: { label: "Two-Part" },
};

/* ============================================================
   FULL TESTS — pairs every Task 1 question with a Task 2 question,
   one-to-one, cycling through chart/essay types so consecutive
   tests don't repeat the same type. Every question is used exactly
   once across the 30 tests.
   ============================================================ */
function buildFullTests() {
  const t1TypeOrder = ["line", "bar", "pie", "table", "process", "map"];
  const t2TypeOrder = ["opinion", "discussion", "advdis", "probsol", "twopart"];

  const t1ByType = {};
  TASK1_QUESTIONS.forEach((q) => {
    if (!t1ByType[q.type]) t1ByType[q.type] = [];
    t1ByType[q.type].push(q);
  });
  const t2ByType = {};
  TASK2_QUESTIONS.forEach((q) => {
    if (!t2ByType[q.type]) t2ByType[q.type] = [];
    t2ByType[q.type].push(q);
  });

  const t1Counters = {};
  const t2Counters = {};
  const tests = [];
  const count = Math.max(TASK1_QUESTIONS.length, TASK2_QUESTIONS.length);
  for (let i = 0; i < count; i++) {
    const t1type = t1TypeOrder[i % t1TypeOrder.length];
    const t2type = t2TypeOrder[i % t2TypeOrder.length];
    const c1 = t1Counters[t1type] || 0;
    const c2 = t2Counters[t2type] || 0;
    const task1 = t1ByType[t1type] ? t1ByType[t1type][c1] : undefined;
    const task2 = t2ByType[t2type] ? t2ByType[t2type][c2] : undefined;
    if (!task1 || !task2) break;
    tests.push({ id: `test-${i + 1}`, number: i + 1, task1, task2 });
    t1Counters[t1type] = c1 + 1;
    t2Counters[t2type] = c2 + 1;
  }
  return tests;
}

const FULL_TESTS = buildFullTests();

/* ============================================================
   RUBRICS (embedded in grading prompt — paraphrased, not verbatim
   official text)
   ============================================================ */
const TASK1_RUBRIC = `Score this IELTS Academic Writing Task 1 response (a short factual report describing visual data, minimum 150 words) on 4 criteria. Each criterion gets a band from 2 to 9 in steps of 0.5.

1. TASK ACHIEVEMENT — Does it cover the key features of the data? Is there a clear overview identifying the main trend(s) or comparison(s), separate from the supporting detail? Are figures used accurately and selectively (the most significant ones, not every single data point)? Is it free of opinion or speculation (Task 1 must stay objective)?
   Band 9: fully covers requirements with a fully developed, clearly highlighted overview.
   Band 7: covers requirements with a clear overview and well-selected supporting detail, only minor omissions.
   Band 5: addresses requirements only partially; overview may be unclear, missing, or the data may be inaccurate or poorly selected.
   Band 4 or below: fails to address requirements adequately; no clear overview; data is just listed, not organised.

2. COHERENCE AND COHESION — Is information organised logically, generally overview-then-detail? Are paragraphs used sensibly? Are linking words and referencing natural, not overused or mechanical?

3. LEXICAL RESOURCE — Is there a sufficient range of vocabulary to describe data (trends, comparisons, proportions) with some flexibility and precision? How frequent are errors in word choice, spelling, or word form?

4. GRAMMATICAL RANGE AND ACCURACY — Is there a mix of simple and complex sentence structures? How frequent and how disruptive are grammar errors?`;

const TASK2_RUBRIC = `Score this IELTS Academic Writing Task 2 response (a full argumentative essay, minimum 250 words) on 4 criteria. Each criterion gets a band from 2 to 9 in steps of 0.5.

1. TASK RESPONSE — Does it address ALL parts of this specific prompt? Is a clear, relevant position established and maintained throughout (for opinion-type prompts)? Are main ideas extended and supported with reasons and examples, not just asserted?
   Band 9: fully and skilfully addresses all parts, with a fully developed position and well-supported ideas throughout.
   Band 7: addresses all parts of the prompt with a clear position; main ideas are extended but may lack some depth.
   Band 5: addresses the prompt only partially; position is unclear or inconsistent; limited development; may include irrelevant detail.
   Band 4 or below: barely addresses the task; position is unclear; ideas are largely undeveloped or repetitive.

2. COHERENCE AND COHESION — Is there logical paragraphing with one central idea per paragraph? Are cohesive devices and referencing used naturally, without feeling mechanical or overused?

3. LEXICAL RESOURCE — Range and precision of vocabulary, including some less common items used appropriately? Is the question's own wording paraphrased naturally rather than copied? How frequent are errors in word choice, collocation, or spelling?

4. GRAMMATICAL RANGE AND ACCURACY — Mix of simple and complex grammatical structures, used with control? How frequent and how severe are the errors?`;

/* ============================================================
   HELPERS
   ============================================================ */
function wordCount(text) {
  const t = (text || "").trim();
  if (!t) return 0;
  return t.split(/\s+/).filter(Boolean).length;
}

function roundToHalf(n) {
  return Math.round(n * 2) / 2;
}

function computeOverallBand(criteria) {
  const vals = [
    criteria.taskAchievement.band,
    criteria.coherence.band,
    criteria.lexical.band,
    criteria.grammar.band,
  ];
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  return roundToHalf(avg);
}

function fmtBand(n) {
  return Number(n).toFixed(1);
}

function formatTime(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

async function gradeEssay({ taskNum, question, essayText }) {
  const rubric = taskNum === 1 ? TASK1_RUBRIC : TASK2_RUBRIC;
  const wc = wordCount(essayText);
  const promptText = `You are an experienced, calibrated IELTS Writing examiner. Score the following Task ${taskNum} response strictly according to the rubric below. Most real candidates score between Band 5 and Band 7.5 — reserve Band 8+ for genuinely excellent responses and Band 4 or below for weak, underdeveloped ones. Base every score and comment only on the actual text given.

RUBRIC:
${rubric}

QUESTION PROMPT:
"${question.prompt}"

SPECIFIC REQUIREMENTS FOR THIS QUESTION:
${question.breakdown.map((b, i) => `${i + 1}. ${b}`).join("\n")}

STUDENT RESPONSE (word count: ${wc}):
"""
${essayText}
"""

Respond with ONLY valid JSON, no markdown code fences, no commentary before or after, exactly matching this shape:
{"criteria":{"taskAchievement":{"band":0,"feedback":""},"coherence":{"band":0,"feedback":""},"lexical":{"band":0,"feedback":""},"grammar":{"band":0,"feedback":""}},"strengths":["","",""],"improvements":["","",""],"rewrite":{"original":"","improved":""}}

Rules: band values must be multiples of 0.5 between 2 and 9. Each feedback string: 1-2 sentences, specific to this response, under 30 words. strengths and improvements: exactly 3 short items each, under 12 words each. rewrite.original must be a real sentence copied verbatim from the student's response (or "" if the response is empty); rewrite.improved must be a stronger version of it, under 25 words.`;

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-6",
      max_tokens: 1000,
      messages: [{ role: "user", content: promptText }],
    }),
  });

  if (!response.ok) {
    throw new Error("Grading service returned an error (" + response.status + ")");
  }
  const data = await response.json();
  const textBlocks = (data.content || [])
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("\n");
  const cleaned = textBlocks.replace(/```json|```/g, "").trim();
  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch (e) {
    throw new Error("Could not read the scoring result. Please try again.");
  }
  if (!parsed || !parsed.criteria) {
    throw new Error("Scoring result was incomplete. Please try again.");
  }
  return parsed;
}

/* ============================================================
   STORAGE
   ============================================================ */
const STORAGE_KEY = "writing-lab-practice-attempts";
const STORAGE_KEY_TESTS = "writing-lab-test-attempts";

async function loadAttemptsFromStorage() {
  try {
    const res = await window.storage.get(STORAGE_KEY, false);
    if (!res || !res.value) return [];
    const parsed = JSON.parse(res.value);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

async function saveAttemptsToStorage(attempts) {
  try {
    await window.storage.set(STORAGE_KEY, JSON.stringify(attempts), false);
    return true;
  } catch (e) {
    return false;
  }
}

async function loadTestAttemptsFromStorage() {
  try {
    const res = await window.storage.get(STORAGE_KEY_TESTS, false);
    if (!res || !res.value) return [];
    const parsed = JSON.parse(res.value);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

async function saveTestAttemptsToStorage(attempts) {
  try {
    await window.storage.set(STORAGE_KEY_TESTS, JSON.stringify(attempts), false);
    return true;
  } catch (e) {
    return false;
  }
}

/* ============================================================
   SMALL UI PRIMITIVES
   ============================================================ */
function TypeBadge({ children, tone = "default" }) {
  const tones = {
    default: "bg-slate-800 text-slate-300 border-slate-700",
    task1: "bg-emerald-500/10 text-emerald-400 border-emerald-500/30",
    task2: "bg-amber-500/10 text-amber-400 border-amber-500/30",
  };
  return (
    <span
      className={`font-data inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs tracking-wide ${tones[tone]}`}
    >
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
  return (
    <span className={`font-data inline-flex items-center rounded-md border px-2 py-0.5 text-sm font-bold ${tone}`}>
      {fmtBand(n)}
    </span>
  );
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
   TASK 1 VISUAL — renders the right chart for the question type
   ============================================================ */
function Task1Visual({ chart }) {
  if (!chart) return null;

  if (chart.kind === "line") {
    return (
      <div className="h-64 w-full rounded-xl border border-slate-800 bg-slate-950 p-4">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chart.data} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
            <XAxis dataKey={chart.xKey} stroke="#64748b" fontSize={12} />
            <YAxis stroke="#64748b" fontSize={12} label={{ value: chart.unit, angle: -90, position: "insideLeft", fill: "#64748b", fontSize: 11 }} />
            <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            {chart.series.map((s) => (
              <Line key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2.5} dot={{ r: 3 }} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (chart.kind === "bar") {
    return (
      <div className="h-64 w-full rounded-xl border border-slate-800 bg-slate-950 p-4">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chart.data} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
            <XAxis dataKey={chart.xKey} stroke="#64748b" fontSize={11} />
            <YAxis stroke="#64748b" fontSize={12} label={{ value: chart.unit, angle: -90, position: "insideLeft", fill: "#64748b", fontSize: 11 }} />
            <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            {chart.series.map((s) => (
              <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color} radius={[3, 3, 0, 0]} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (chart.kind === "pie") {
    const cols = chart.datasets.length > 1 ? "grid-cols-2" : "grid-cols-1";
    return (
      <div className={`grid ${cols} gap-3`}>
        {chart.datasets.map((ds) => (
          <div key={ds.label} className="rounded-xl border border-slate-800 bg-slate-950 p-3">
            <div className="font-data mb-1 text-center text-xs text-slate-500">{ds.label}</div>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={ds.data} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={75} label={{ fontSize: 10, fill: "#94a3b8" }}>
                    {ds.data.map((entry, i) => (
                      <Cell key={i} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (chart.kind === "table") {
    return (
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="bg-slate-900">
              {chart.columns.map((c) => (
                <th key={c} className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-emerald-400">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {chart.rows.map((row, i) => (
              <tr key={i} className={i % 2 === 0 ? "bg-slate-950" : "bg-slate-900/40"}>
                {row.map((cell, j) => (
                  <td key={j} className="font-data border-b border-slate-900 px-4 py-2.5 text-slate-200">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (chart.kind === "process") {
    return (
      <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
        <div className="flex flex-col gap-2">
          {chart.steps.map((step, i) => (
            <div key={i} className="flex items-center gap-3">
              <div className="font-data flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-xs font-bold text-emerald-400">
                {i + 1}
              </div>
              <div className="font-body flex-1 rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2 text-sm text-slate-200">
                {step}
              </div>
              {i < chart.steps.length - 1 ? (
                <ChevronRight className="h-4 w-4 flex-shrink-0 text-slate-700" />
              ) : (
                <div className="w-4 flex-shrink-0" />
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (chart.kind === "map") {
    return (
      <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
        <div className="mb-3 grid grid-cols-2 gap-3">
          <div className="rounded-lg border border-slate-800 bg-slate-900/60 py-6 text-center">
            <div className="font-data text-xs uppercase tracking-wider text-slate-500">{chart.before}</div>
          </div>
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 py-6 text-center">
            <div className="font-data text-xs uppercase tracking-wider text-emerald-400">{chart.after}</div>
          </div>
        </div>
        <div className="font-data mb-2 text-xs uppercase tracking-wider text-slate-500">Key changes shown on the map</div>
        <ul className="space-y-1.5">
          {chart.changes.map((c, i) => (
            <li key={i} className="font-body flex items-start gap-2 text-sm text-slate-300">
              <ArrowRight className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-emerald-400" />
              {c}
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return null;
}

/* ============================================================
   QUESTION CARD
   ============================================================ */
function QuestionCard({ q, onSelect, bestAttempt }) {
  const typeMeta = q.task === 1 ? TASK1_TYPE_META[q.type] : TASK2_TYPE_META[q.type];
  const Icon = q.task === 1 ? typeMeta.icon : FileText;
  return (
    <button
      onClick={() => onSelect(q)}
      className="group flex flex-col items-start rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-left transition hover:border-emerald-500/40 hover:bg-slate-900"
    >
      <div className="mb-2 flex w-full items-center justify-between">
        <TypeBadge tone={q.task === 1 ? "task1" : "task2"}>
          <Icon className="h-3 w-3" />
          {typeMeta.label}
        </TypeBadge>
        {bestAttempt ? <BandPill band={bestAttempt.overallBand} /> : null}
      </div>
      <div className="font-display text-base font-semibold text-slate-100 group-hover:text-white">{q.title}</div>
      <div className="font-body mt-1.5 line-clamp-2 text-sm text-slate-500">{q.prompt}</div>
      <div className="font-body mt-3 inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
        {bestAttempt ? "Practice again" : "Start practising"}
        <ArrowRight className="h-3 w-3" />
      </div>
    </button>
  );
}

/* ============================================================
   BAND GAUGE (results screen)
   ============================================================ */
function BandGauge({ label, icon: Icon, band, feedback, reveal }) {
  const pct = Math.max(0, Math.min(100, (band / 9) * 100));
  let barColor = "bg-red-500";
  if (band >= 7) barColor = "bg-emerald-500";
  else if (band >= 5.5) barColor = "bg-amber-500";

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4 text-slate-500" />
          <span className="font-body text-sm font-semibold text-slate-200">{label}</span>
        </div>
        <span className="font-data text-lg font-bold text-slate-100">{fmtBand(band)}</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
        <div
          className={`h-full rounded-full ${barColor} transition-all duration-700 ease-out`}
          style={{ width: reveal ? `${pct}%` : "0%" }}
        />
      </div>
      <p className="font-body mt-2 text-xs leading-relaxed text-slate-500">{feedback}</p>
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
            <div className="font-display text-sm font-bold leading-none text-white">Writing Lab</div>
            <div className="font-data text-xs leading-none text-slate-500">IELTS PRACTICE · AI-SCORED</div>
          </div>
        </div>
        <nav className="flex items-center gap-1">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active =
              screen === t.id ||
              (t.id === "tests" && (screen === "testRunner" || screen === "testResults")) ||
              (t.id === "bank" && (screen === "workbench" || screen === "results"));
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
   BANK SCREEN
   ============================================================ */
function BankScreen({ attempts, onSelectQuestion }) {
  const [taskTab, setTaskTab] = useState(1);
  const [typeFilter, setTypeFilter] = useState("all");

  const attemptsByQuestion = useMemo(() => {
    const map = {};
    for (const a of attempts) {
      if (!map[a.questionId]) map[a.questionId] = a; // attempts are newest-first
    }
    return map;
  }, [attempts]);

  const avgBand = useMemo(() => {
    if (attempts.length === 0) return "—";
    const sum = attempts.reduce((s, a) => s + a.overallBand, 0);
    return fmtBand(sum / attempts.length);
  }, [attempts]);

  const pool = taskTab === 1 ? TASK1_QUESTIONS : TASK2_QUESTIONS;
  const typeMeta = taskTab === 1 ? TASK1_TYPE_META : TASK2_TYPE_META;
  const filtered = typeFilter === "all" ? pool : pool.filter((q) => q.type === typeFilter);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-6">
        <div className="font-data mb-2 text-xs uppercase tracking-widest text-emerald-400">Quick Practice · Single Questions</div>
        <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">Drill one question at a time</h1>
        <p className="font-body mt-2 max-w-2xl text-sm text-slate-400">
          Prefer full timed tests? Head to the <span className="text-slate-200">Full Tests</span> tab. This view is
          for isolating one chart type or essay type and getting scored on just that.
        </p>
        <div className="mt-4 grid grid-cols-3 gap-3 sm:max-w-md">
          <StatReadout label="Questions" value="60" />
          <StatReadout label="Your attempts" value={attempts.length} />
          <StatReadout label="Avg. band" value={avgBand} />
        </div>
      </div>

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <button
          onClick={() => { setTaskTab(1); setTypeFilter("all"); }}
          className={`font-body rounded-lg px-4 py-2 text-sm font-semibold transition ${
            taskTab === 1 ? "bg-emerald-500 text-slate-950" : "bg-slate-900 text-slate-400 hover:text-slate-200"
          }`}
        >
          Task 1 — Reports (30)
        </button>
        <button
          onClick={() => { setTaskTab(2); setTypeFilter("all"); }}
          className={`font-body rounded-lg px-4 py-2 text-sm font-semibold transition ${
            taskTab === 2 ? "bg-amber-500 text-slate-950" : "bg-slate-900 text-slate-400 hover:text-slate-200"
          }`}
        >
          Task 2 — Essays (30)
        </button>
      </div>

      <div className="mb-6 flex flex-wrap gap-2">
        <button
          onClick={() => setTypeFilter("all")}
          className={`font-data rounded-full border px-3 py-1 text-xs transition ${
            typeFilter === "all" ? "border-slate-500 text-white" : "border-slate-800 text-slate-500 hover:text-slate-300"
          }`}
        >
          All types
        </button>
        {Object.entries(typeMeta).map(([key, meta]) => (
          <button
            key={key}
            onClick={() => setTypeFilter(key)}
            className={`font-data rounded-full border px-3 py-1 text-xs transition ${
              typeFilter === key ? "border-slate-500 text-white" : "border-slate-800 text-slate-500 hover:text-slate-300"
            }`}
          >
            {meta.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((q) => (
          <QuestionCard key={q.id} q={q} onSelect={onSelectQuestion} bestAttempt={attemptsByQuestion[q.id]} />
        ))}
      </div>
    </div>
  );
}

/* ============================================================
   TEST CARD
   ============================================================ */
function TestCard({ test, attempt, onStart, onViewResult }) {
  const t1Meta = TASK1_TYPE_META[test.task1.type];
  const t2Meta = TASK2_TYPE_META[test.task2.type];
  const T1Icon = t1Meta.icon;
  return (
    <div className="flex flex-col rounded-xl border border-slate-800 bg-slate-900/60 p-4 transition hover:border-emerald-500/40">
      <div className="mb-2.5 flex items-center justify-between">
        <span className="font-data text-xs font-bold tracking-wide text-slate-500">TEST {String(test.number).padStart(2, "0")}</span>
        {attempt ? <BandPill band={attempt.overallWritingBand} /> : <span className="font-data text-xs text-slate-600">Not started</span>}
      </div>
      <div className="mb-1 flex items-center gap-1.5">
        <T1Icon className="h-3.5 w-3.5 text-emerald-400" />
        <span className="font-body text-xs text-slate-300">{t1Meta.label}</span>
      </div>
      <div className="mb-3 flex items-center gap-1.5">
        <FileText className="h-3.5 w-3.5 text-amber-400" />
        <span className="font-body text-xs text-slate-300">{t2Meta.label}</span>
      </div>
      <div className="mt-auto flex gap-2">
        {attempt ? (
          <>
            <GhostButton onClick={() => onViewResult(attempt)} className="flex-1 py-1.5 text-xs">
              View result
            </GhostButton>
            <GhostButton onClick={() => onStart(test)} className="py-1.5 text-xs">
              Retake
            </GhostButton>
          </>
        ) : (
          <PrimaryButton onClick={() => onStart(test)} icon={ArrowRight} className="w-full py-1.5 text-xs">
            Start test
          </PrimaryButton>
        )}
      </div>
    </div>
  );
}

/* ============================================================
   TEST LIST SCREEN
   ============================================================ */
function TestListScreen({ testAttempts, onStartTest, onViewResult }) {
  const attemptByTest = useMemo(() => {
    const map = {};
    for (const a of testAttempts) {
      if (!map[a.testId]) map[a.testId] = a; // newest-first
    }
    return map;
  }, [testAttempts]);

  const completedCount = Object.keys(attemptByTest).length;
  const avgOverall = useMemo(() => {
    if (testAttempts.length === 0) return "—";
    const sum = testAttempts.reduce((s, a) => s + a.overallWritingBand, 0);
    return fmtBand(sum / testAttempts.length);
  }, [testAttempts]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-8">
        <div className="font-data mb-2 text-xs uppercase tracking-widest text-emerald-400">Module File // IELTS Academic Writing</div>
        <h1 className="font-display text-3xl font-bold text-white sm:text-4xl">
          30 full mock tests.<br />One combined band, every time.
        </h1>
        <p className="font-body mt-3 max-w-2xl text-slate-400">
          Each test pairs one Task 1 report with one Task 2 essay, exactly like the real exam — 20 minutes then 40
          minutes, scored together. Your Writing band is calculated the official way: (Task 1 + 2 × Task 2) ÷ 3.
        </p>
        <div className="mt-6 grid grid-cols-3 gap-3 sm:max-w-md">
          <StatReadout label="Tests" value="30" />
          <StatReadout label="Completed" value={`${completedCount}/30`} />
          <StatReadout label="Avg. overall band" value={avgOverall} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {FULL_TESTS.map((test) => (
          <TestCard key={test.id} test={test} attempt={attemptByTest[test.id]} onStart={onStartTest} onViewResult={onViewResult} />
        ))}
      </div>
    </div>
  );
}

/* ============================================================
   TASK WRITER PANE — the prompt + visual + checklist + textarea
   used inside a running full test (Task 1 or Task 2 stage)
   ============================================================ */
function TaskWriterPane({ question, targetWords, recommendedWords, totalSeconds, text, onTextChange }) {
  const [checklist, setChecklist] = useState(() => question.breakdown.map(() => false));
  const [seconds, setSeconds] = useState(totalSeconds);
  const [running, setRunning] = useState(true);
  const intervalRef = useRef(null);

  useEffect(() => {
    if (running) {
      intervalRef.current = setInterval(() => setSeconds((s) => (s > 0 ? s - 1 : 0)), 1000);
    }
    return () => clearInterval(intervalRef.current);
  }, [running]);

  function toggleCheck(i) {
    setChecklist((c) => c.map((v, idx) => (idx === i ? !v : v)));
  }

  const wc = wordCount(text);
  const wcOk = wc >= targetWords;
  const isTask1 = question.task === 1;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
      <div className="lg:col-span-2">
        <div className="mb-3 flex items-center gap-2">
          <TypeBadge tone={isTask1 ? "task1" : "task2"}>Task {question.task}</TypeBadge>
          <TypeBadge>{question.typeLabel}</TypeBadge>
        </div>
        <h2 className="font-display text-2xl font-bold text-white">{question.title}</h2>
        <p className="font-body mt-2 text-sm leading-relaxed text-slate-300">{question.prompt}</p>

        {isTask1 ? (
          <div className="mt-4">
            <Task1Visual chart={question.chart} />
          </div>
        ) : null}

        <div className="mt-5">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-body text-sm font-semibold text-slate-200">Your response</span>
            <span className={`font-data text-xs ${wcOk ? "text-emerald-400" : "text-slate-500"}`}>
              {wc} / {targetWords} words {wcOk ? "✓" : `(aim for ${recommendedWords}+)`}
            </span>
          </div>
          <textarea
            value={text}
            onChange={(e) => onTextChange(e.target.value)}
            placeholder={`Write your Task ${question.task} response here...`}
            className="font-body h-72 w-full rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-sm leading-relaxed text-slate-100 placeholder-slate-600 outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/30"
          />
        </div>
      </div>

      <div className="space-y-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-1.5 font-body text-sm font-semibold text-slate-200">
              <Clock className="h-4 w-4 text-slate-500" /> Timer
            </div>
            <span className={`font-data text-xl font-bold ${seconds === 0 ? "text-red-400" : seconds < 120 ? "text-amber-400" : "text-slate-100"}`}>
              {formatTime(seconds)}
            </span>
          </div>
          <div className="flex gap-2">
            <GhostButton onClick={() => setRunning((r) => !r)} className="flex-1">
              {running ? "Pause" : "Resume"}
            </GhostButton>
            <GhostButton onClick={() => { setRunning(true); setSeconds(totalSeconds); }}>Reset</GhostButton>
          </div>
          <p className="font-body mt-2 text-xs text-slate-600">
            Real allowance: {isTask1 ? "20" : "40"} minutes. This is a visual timer only — it won't submit for you.
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="mb-3 flex items-center gap-1.5 font-body text-sm font-semibold text-slate-200">
            <CheckCircle2 className="h-4 w-4 text-slate-500" /> This question breaks down to:
          </div>
          <div className="space-y-2">
            {question.breakdown.map((b, i) => (
              <button key={i} onClick={() => toggleCheck(i)} className="flex w-full items-start gap-2 text-left">
                {checklist[i] ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-400" />
                ) : (
                  <Circle className="mt-0.5 h-4 w-4 flex-shrink-0 text-slate-700" />
                )}
                <span className={`font-body text-xs leading-relaxed ${checklist[i] ? "text-slate-500 line-through" : "text-slate-300"}`}>
                  {b}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   TEST RUNNER SCREEN — Task 1 → Task 2 → combined scoring
   ============================================================ */
function TestRunnerScreen({ test, onExit, onComplete }) {
  const [phase, setPhase] = useState("task1"); // task1 | task2 | scoring
  const [task1Text, setTask1Text] = useState("");
  const [task2Text, setTask2Text] = useState("");
  const [error, setError] = useState(null);

  async function handleFinalSubmit() {
    setError(null);
    setPhase("scoring");
    try {
      const [t1Result, t2Result] = await Promise.all([
        gradeEssay({ taskNum: 1, question: test.task1, essayText: task1Text }),
        gradeEssay({ taskNum: 2, question: test.task2, essayText: task2Text }),
      ]);
      const t1Band = computeOverallBand(t1Result.criteria);
      const t2Band = computeOverallBand(t2Result.criteria);
      const overallWritingBand = roundToHalf((t1Band + 2 * t2Band) / 3);

      const attempt = {
        id: `t-${Date.now()}`,
        testId: test.id,
        testNumber: test.number,
        date: new Date().toISOString(),
        overallWritingBand,
        task1: {
          questionId: test.task1.id,
          wordCount: wordCount(task1Text),
          overallBand: t1Band,
          criteria: t1Result.criteria,
          strengths: t1Result.strengths,
          improvements: t1Result.improvements,
          rewrite: t1Result.rewrite,
        },
        task2: {
          questionId: test.task2.id,
          wordCount: wordCount(task2Text),
          overallBand: t2Band,
          criteria: t2Result.criteria,
          strengths: t2Result.strengths,
          improvements: t2Result.improvements,
          rewrite: t2Result.rewrite,
        },
      };
      onComplete(attempt);
    } catch (e) {
      setError(e && e.message ? e.message : "Something went wrong while scoring. Please try again.");
      setPhase("task2");
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <div className="mb-4 flex items-center justify-between">
        <button onClick={onExit} className="font-body inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-300">
          <ChevronLeft className="h-4 w-4" /> Exit test
        </button>
        <div className="flex items-center gap-2">
          <span className={`font-data rounded-full border px-3 py-1 text-xs ${phase === "task1" ? "border-emerald-500/40 text-emerald-400" : "border-slate-800 text-slate-600"}`}>
            1. Task 1
          </span>
          <ChevronRight className="h-3.5 w-3.5 text-slate-700" />
          <span className={`font-data rounded-full border px-3 py-1 text-xs ${phase === "task2" ? "border-amber-500/40 text-amber-400" : "border-slate-800 text-slate-600"}`}>
            2. Task 2
          </span>
        </div>
      </div>

      <div className="mb-3 font-data text-xs uppercase tracking-widest text-slate-500">Test {test.number} of 30</div>

      {phase === "task1" && (
        <>
          <TaskWriterPane
            question={test.task1}
            targetWords={150}
            recommendedWords={170}
            totalSeconds={20 * 60}
            text={task1Text}
            onTextChange={setTask1Text}
          />
          <div className="mt-5 flex items-center justify-between">
            <span className="font-body text-xs text-slate-500">Both tasks are scored together once you submit the full test.</span>
            <PrimaryButton onClick={() => setPhase("task2")} icon={ArrowRight} disabled={task1Text.trim().length === 0}>
              Finish Task 1 · Continue to Task 2
            </PrimaryButton>
          </div>
        </>
      )}

      {phase === "task2" && (
        <>
          <button
            onClick={() => setPhase("task1")}
            className="font-body mb-3 inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-300"
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Back to Task 1 (your answer is saved)
          </button>
          <TaskWriterPane
            question={test.task2}
            targetWords={250}
            recommendedWords={270}
            totalSeconds={40 * 60}
            text={task2Text}
            onTextChange={setTask2Text}
          />
          {error ? (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0 text-red-400" />
              <p className="font-body text-sm text-red-300">{error}</p>
            </div>
          ) : null}
          <div className="mt-5 flex items-center justify-between">
            <span className="font-body text-xs text-slate-500">Scores both tasks against the real band descriptors — about 20–30 seconds.</span>
            <PrimaryButton onClick={handleFinalSubmit} icon={Send} disabled={task2Text.trim().length === 0}>
              Submit full test
            </PrimaryButton>
          </div>
        </>
      )}

      {phase === "scoring" && (
        <div className="flex flex-col items-center justify-center py-24">
          <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
          <p className="font-body mt-4 text-sm text-slate-400">Scoring Task 1 and Task 2 against the band descriptors...</p>
        </div>
      )}
    </div>
  );
}

/* ============================================================
   FULL TEST RESULTS SCREEN
   ============================================================ */
function TaskResultBlock({ label, result, taskNum }) {
  const isTask1 = taskNum === 1;
  const criteriaList = [
    { key: "taskAchievement", label: isTask1 ? "Task Achievement" : "Task Response", icon: Target },
    { key: "coherence", label: "Coherence & Cohesion", icon: Link2 },
    { key: "lexical", label: "Lexical Resource", icon: Type },
    { key: "grammar", label: "Grammatical Range & Accuracy", icon: Sliders },
  ];
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <TypeBadge tone={isTask1 ? "task1" : "task2"}>Task {taskNum}</TypeBadge>
          <span className="font-body text-sm font-semibold text-slate-200">{label}</span>
        </div>
        <BandPill band={result.overallBand} />
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {criteriaList.map((c) => (
          <div key={c.key} className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5">
            <div className="mb-1 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <c.icon className="h-3.5 w-3.5 text-slate-500" />
                <span className="font-body text-xs font-medium text-slate-300">{c.label}</span>
              </div>
              <span className="font-data text-sm font-bold text-slate-100">{fmtBand(result.criteria[c.key].band)}</span>
            </div>
            <p className="font-body text-xs leading-relaxed text-slate-500">{result.criteria[c.key].feedback}</p>
          </div>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div>
          <div className="font-body mb-1 text-xs font-semibold text-emerald-400">Strengths</div>
          <ul className="space-y-0.5">
            {result.strengths.map((s, i) => (
              <li key={i} className="font-body text-xs text-slate-400">• {s}</li>
            ))}
          </ul>
        </div>
        <div>
          <div className="font-body mb-1 text-xs font-semibold text-amber-400">To improve</div>
          <ul className="space-y-0.5">
            {result.improvements.map((s, i) => (
              <li key={i} className="font-body text-xs text-slate-400">• {s}</li>
            ))}
          </ul>
        </div>
      </div>
      {result.rewrite && result.rewrite.original ? (
        <div className="mt-3 rounded-lg border border-slate-800 bg-slate-950/60 p-2.5">
          <p className="font-body text-xs text-slate-500">"{result.rewrite.original}"</p>
          <p className="font-body mt-1 text-xs text-emerald-300">→ "{result.rewrite.improved}"</p>
        </div>
      ) : null}
      <p className="font-body mt-2 text-xs text-slate-600">{result.wordCount} words</p>
    </div>
  );
}

function FullTestResultsScreen({ attempt, test, onBack, onRetry, onHistory }) {
  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    setRevealed(false);
    const t = setTimeout(() => setRevealed(true), 150);
    return () => clearTimeout(t);
  }, [attempt.id]);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <button onClick={onBack} className="font-body mb-4 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-300">
        <ChevronLeft className="h-4 w-4" /> Back to full tests
      </button>

      <div className="mb-6 rounded-2xl border border-emerald-500/20 bg-gradient-to-br from-emerald-500/10 via-slate-900 to-slate-900 p-6 text-center sm:p-10">
        <div className="font-data mb-2 text-xs uppercase tracking-widest text-emerald-400">
          Test {attempt.testNumber} of 30 · Overall Writing Band
        </div>
        <div
          className={`font-display mx-auto text-6xl font-bold text-white transition-all duration-700 sm:text-7xl ${
            revealed ? "scale-100 opacity-100" : "scale-90 opacity-0"
          }`}
        >
          {fmtBand(attempt.overallWritingBand)}
        </div>
        <div className="font-data mt-3 text-xs text-slate-500">
          (Task 1: {fmtBand(attempt.task1.overallBand)} + 2 × Task 2: {fmtBand(attempt.task2.overallBand)}) ÷ 3
        </div>
        <div className="font-body mt-1 text-xs text-slate-600">Scored {new Date(attempt.date).toLocaleDateString()}</div>
      </div>

      <div className="space-y-4">
        <TaskResultBlock label={test ? test.task1.title : "Task 1"} result={attempt.task1} taskNum={1} />
        <TaskResultBlock label={test ? test.task2.title : "Task 2"} result={attempt.task2} taskNum={2} />
      </div>

      <div className="mt-6 flex flex-wrap gap-3">
        <PrimaryButton onClick={onBack} icon={ArrowRight}>Back to full tests</PrimaryButton>
        <GhostButton onClick={onHistory} icon={HistoryIcon}>View progress</GhostButton>
      </div>

      <p className="font-body mt-6 text-xs text-slate-600">
        This is an AI-estimated band for practice purposes, calibrated against the public IELTS Writing band
        descriptors — not an official IELTS result, and real examiners may score differently.
      </p>
    </div>
  );
}

/* ============================================================
   WORKBENCH SCREEN
   ============================================================ */
function WorkbenchScreen({ question, onBack, onSubmit, scoring, scoreError }) {
  const isTask1 = question.task === 1;
  const targetWords = isTask1 ? 150 : 250;
  const recommendedWords = isTask1 ? 170 : 270;
  const totalSeconds = isTask1 ? 20 * 60 : 40 * 60;

  const [answerText, setAnswerText] = useState("");
  const [checklist, setChecklist] = useState(() => question.breakdown.map(() => false));
  const [seconds, setSeconds] = useState(totalSeconds);
  const [running, setRunning] = useState(false);
  const intervalRef = useRef(null);

  useEffect(() => {
    if (running) {
      intervalRef.current = setInterval(() => {
        setSeconds((s) => (s > 0 ? s - 1 : 0));
      }, 1000);
    }
    return () => clearInterval(intervalRef.current);
  }, [running]);

  const wc = wordCount(answerText);
  const wcOk = wc >= targetWords;
  const timeUp = seconds === 0;

  function toggleCheck(i) {
    setChecklist((c) => c.map((v, idx) => (idx === i ? !v : v)));
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <button onClick={onBack} className="font-body mb-4 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-300">
        <ChevronLeft className="h-4 w-4" /> Back to question bank
      </button>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <div className="mb-3 flex items-center gap-2">
            <TypeBadge tone={isTask1 ? "task1" : "task2"}>Task {question.task}</TypeBadge>
            <TypeBadge>{question.typeLabel}</TypeBadge>
          </div>
          <h2 className="font-display text-2xl font-bold text-white">{question.title}</h2>
          <p className="font-body mt-2 text-sm leading-relaxed text-slate-300">{question.prompt}</p>

          {isTask1 ? (
            <div className="mt-4">
              <Task1Visual chart={question.chart} />
            </div>
          ) : null}

          <div className="mt-5">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-body text-sm font-semibold text-slate-200">Your response</span>
              <span className={`font-data text-xs ${wcOk ? "text-emerald-400" : "text-slate-500"}`}>
                {wc} / {targetWords} words {wcOk ? "✓" : `(aim for ${recommendedWords}+)`}
              </span>
            </div>
            <textarea
              value={answerText}
              onChange={(e) => setAnswerText(e.target.value)}
              placeholder={`Write your Task ${question.task} response here...`}
              className="font-body h-72 w-full rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-sm leading-relaxed text-slate-100 placeholder-slate-600 outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/30"
            />
          </div>

          {scoreError ? (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0 text-red-400" />
              <p className="font-body text-sm text-red-300">{scoreError}</p>
            </div>
          ) : null}

          <div className="mt-4 flex items-center justify-between">
            <span className="font-body text-xs text-slate-500">
              Scored against the real Task {question.task} band descriptors — takes about 15 seconds.
            </span>
            <PrimaryButton
              onClick={() => onSubmit(question, answerText)}
              disabled={scoring || wc === 0}
              icon={scoring ? Loader2 : Send}
            >
              {scoring ? "Scoring..." : "Submit for scoring"}
            </PrimaryButton>
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-body text-sm font-semibold text-slate-200">
                <Clock className="h-4 w-4 text-slate-500" /> Timer
              </div>
              <span className={`font-data text-xl font-bold ${timeUp ? "text-red-400" : seconds < 120 ? "text-amber-400" : "text-slate-100"}`}>
                {formatTime(seconds)}
              </span>
            </div>
            <div className="flex gap-2">
              <GhostButton onClick={() => setRunning((r) => !r)} className="flex-1">
                {running ? "Pause" : "Start"}
              </GhostButton>
              <GhostButton onClick={() => { setRunning(false); setSeconds(totalSeconds); }}>Reset</GhostButton>
            </div>
            <p className="font-body mt-2 text-xs text-slate-600">
              Real allowance: {isTask1 ? "20" : "40"} minutes. This is a visual timer only — it won't submit for you.
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="mb-3 flex items-center gap-1.5 font-body text-sm font-semibold text-slate-200">
              <CheckCircle2 className="h-4 w-4 text-slate-500" /> This question breaks down to:
            </div>
            <div className="space-y-2">
              {question.breakdown.map((b, i) => (
                <button key={i} onClick={() => toggleCheck(i)} className="flex w-full items-start gap-2 text-left">
                  {checklist[i] ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-400" />
                  ) : (
                    <Circle className="mt-0.5 h-4 w-4 flex-shrink-0 text-slate-700" />
                  )}
                  <span className={`font-body text-xs leading-relaxed ${checklist[i] ? "text-slate-500 line-through" : "text-slate-300"}`}>
                    {b}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   RESULTS SCREEN
   ============================================================ */
function ResultsScreen({ attempt, question, onBack, onRetry, onHistory }) {
  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    setRevealed(false);
    const t = setTimeout(() => setRevealed(true), 150);
    return () => clearTimeout(t);
  }, [attempt.id]);

  const isTask1 = attempt.task === 1;
  const criteriaList = [
    { key: "taskAchievement", label: isTask1 ? "Task Achievement" : "Task Response", icon: Target },
    { key: "coherence", label: "Coherence & Cohesion", icon: Link2 },
    { key: "lexical", label: "Lexical Resource", icon: Type },
    { key: "grammar", label: "Grammatical Range & Accuracy", icon: Sliders },
  ];

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <button onClick={onBack} className="font-body mb-4 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-300">
        <ChevronLeft className="h-4 w-4" /> Back to question bank
      </button>

      <div className="mb-6 rounded-2xl border border-emerald-500/20 bg-gradient-to-br from-emerald-500/10 via-slate-900 to-slate-900 p-6 text-center sm:p-10">
        <div className="font-data mb-2 text-xs uppercase tracking-widest text-emerald-400">
          Task {attempt.task} · {question ? question.title : ""}
        </div>
        <div
          className={`font-display mx-auto text-6xl font-bold text-white transition-all duration-700 sm:text-7xl ${
            revealed ? "scale-100 opacity-100" : "scale-90 opacity-0"
          }`}
        >
          {fmtBand(attempt.overallBand)}
        </div>
        <div className="font-body mt-2 text-sm text-slate-400">Estimated band for this response</div>
        <div className="font-body mt-1 text-xs text-slate-600">{attempt.wordCount} words · scored {new Date(attempt.date).toLocaleDateString()}</div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {criteriaList.map((c) => (
          <BandGauge
            key={c.key}
            label={c.label}
            icon={c.icon}
            band={attempt.criteria[c.key].band}
            feedback={attempt.criteria[c.key].feedback}
            reveal={revealed}
          />
        ))}
      </div>

      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="font-body mb-2 flex items-center gap-1.5 text-sm font-semibold text-emerald-400">
            <Check className="h-4 w-4" /> Strengths
          </div>
          <ul className="space-y-1.5">
            {attempt.strengths.map((s, i) => (
              <li key={i} className="font-body text-sm text-slate-300">• {s}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="font-body mb-2 flex items-center gap-1.5 text-sm font-semibold text-amber-400">
            <AlertTriangle className="h-4 w-4" /> To improve
          </div>
          <ul className="space-y-1.5">
            {attempt.improvements.map((s, i) => (
              <li key={i} className="font-body text-sm text-slate-300">• {s}</li>
            ))}
          </ul>
        </div>
      </div>

      {attempt.rewrite && attempt.rewrite.original ? (
        <div className="mt-4 rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="font-body mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-200">
            <RefreshCw className="h-4 w-4 text-slate-500" /> One sentence, sharpened
          </div>
          <p className="font-body text-sm text-slate-500">
            <span className="font-data mr-1 text-xs text-slate-600">FROM YOUR RESPONSE</span>
            <br />"{attempt.rewrite.original}"
          </p>
          <p className="font-body mt-2 text-sm text-emerald-300">
            <span className="font-data mr-1 text-xs text-emerald-600">STRONGER VERSION</span>
            <br />"{attempt.rewrite.improved}"
          </p>
        </div>
      ) : null}

      <div className="mt-6 flex flex-wrap gap-3">
        <PrimaryButton onClick={onRetry} icon={ArrowRight}>Practice another question</PrimaryButton>
        <GhostButton onClick={onHistory} icon={HistoryIcon}>View progress</GhostButton>
      </div>

      <p className="font-body mt-6 text-xs text-slate-600">
        This is an AI-estimated band for practice purposes, calibrated against the public IELTS Writing band
        descriptors — not an official IELTS result, and real examiners may score differently.
      </p>
    </div>
  );
}

/* ============================================================
   HISTORY SCREEN
   ============================================================ */
function HistoryScreen({ attempts = [], testAttempts = [], onOpenAttempt, onOpenTestAttempt, onBack }) {
  const chronological = useMemo(() => [...attempts].reverse(), [attempts]);
  const task1Attempts = chronological.filter((a) => a.task === 1);
  const task2Attempts = chronological.filter((a) => a.task === 2);

  const avg = (arr, key) => (arr.length ? arr.reduce((s, a) => s + a[key], 0) / arr.length : null);
  const avg1 = avg(task1Attempts, "overallBand");
  const avg2 = avg(task2Attempts, "overallBand");
  const avgOverallTest = avg(testAttempts, "overallWritingBand");

  function trendData(arr, key) {
    return arr.map((a, i) => ({ attempt: i + 1, band: a[key] }));
  }
  const testTrend = useMemo(() => trendData([...testAttempts].reverse(), "overallWritingBand"), [testAttempts]);

  if (attempts.length === 0 && testAttempts.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6">
        <HistoryIcon className="mx-auto mb-4 h-10 w-10 text-slate-700" />
        <h2 className="font-display text-2xl font-bold text-white">No attempts yet</h2>
        <p className="font-body mx-auto mt-2 max-w-md text-sm text-slate-500">
          Complete a full test or a quick practice question and your progress will show up here — band trends and
          an overall Writing band.
        </p>
        <PrimaryButton onClick={onBack} className="mx-auto mt-6" icon={ArrowRight}>
          Go to full tests
        </PrimaryButton>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <h1 className="font-display text-3xl font-bold text-white">Your progress</h1>
      <p className="font-body mt-2 text-slate-400">Every attempt, scored and tracked over time.</p>

      {/* FULL TESTS SECTION */}
      <div className="mt-8">
        <div className="font-data mb-3 text-xs uppercase tracking-widest text-emerald-400">Full tests</div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatReadout label="Tests completed" value={`${testAttempts.length ? new Set(testAttempts.map((a) => a.testId)).size : 0}/30`} />
          <StatReadout label="Total attempts" value={testAttempts.length} />
          <StatReadout label="Avg. overall band" value={avgOverallTest ? fmtBand(avgOverallTest) : "—"} />
          <StatReadout label="Latest overall band" value={testAttempts.length ? fmtBand(testAttempts[0].overallWritingBand) : "—"} />
        </div>

        <div className="mt-4 rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="font-body mb-3 text-sm font-semibold text-slate-200">Overall Writing band trend</div>
          {testTrend.length > 1 ? (
            <div className="h-40 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={testTrend} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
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
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500">Task 1</th>
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500">Task 2</th>
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500">Overall</th>
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500"></th>
                </tr>
              </thead>
              <tbody>
                {testAttempts.map((a, i) => (
                  <tr key={a.id} className={i % 2 === 0 ? "bg-slate-950" : "bg-slate-900/40"}>
                    <td className="font-data px-4 py-2.5 text-xs text-slate-500">{new Date(a.date).toLocaleDateString()}</td>
                    <td className="font-body px-4 py-2.5 text-slate-200">Test {a.testNumber}</td>
                    <td className="px-4 py-2.5"><BandPill band={a.task1.overallBand} /></td>
                    <td className="px-4 py-2.5"><BandPill band={a.task2.overallBand} /></td>
                    <td className="px-4 py-2.5"><BandPill band={a.overallWritingBand} /></td>
                    <td className="px-4 py-2.5 text-right">
                      <button onClick={() => onOpenTestAttempt(a)} className="font-body text-xs font-medium text-emerald-400 hover:underline">
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>

      {/* QUICK PRACTICE SECTION */}
      {attempts.length > 0 ? (
        <div className="mt-10">
          <div className="font-data mb-3 text-xs uppercase tracking-widest text-slate-500">Quick practice</div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatReadout label="Total attempts" value={attempts.length} />
            <StatReadout label="Avg. Task 1" value={avg1 ? fmtBand(avg1) : "—"} />
            <StatReadout label="Avg. Task 2" value={avg2 ? fmtBand(avg2) : "—"} />
            <StatReadout label="Latest band" value={attempts.length ? fmtBand(attempts[0].overallBand) : "—"} />
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
              <div className="font-body mb-3 text-sm font-semibold text-slate-200">Task 1 trend</div>
              {task1Attempts.length > 1 ? (
                <div className="h-40 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trendData(task1Attempts, "overallBand")} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="attempt" stroke="#64748b" fontSize={11} />
                      <YAxis domain={[0, 9]} stroke="#64748b" fontSize={11} />
                      <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }} />
                      <Line type="monotone" dataKey="band" stroke="#34d399" strokeWidth={2.5} dot={{ r: 3 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="font-body py-10 text-center text-xs text-slate-600">Score at least 2 Task 1 attempts to see a trend.</p>
              )}
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
              <div className="font-body mb-3 text-sm font-semibold text-slate-200">Task 2 trend</div>
              {task2Attempts.length > 1 ? (
                <div className="h-40 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trendData(task2Attempts, "overallBand")} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="attempt" stroke="#64748b" fontSize={11} />
                      <YAxis domain={[0, 9]} stroke="#64748b" fontSize={11} />
                      <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }} />
                      <Line type="monotone" dataKey="band" stroke="#fbbf24" strokeWidth={2.5} dot={{ r: 3 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="font-body py-10 text-center text-xs text-slate-600">Score at least 2 Task 2 attempts to see a trend.</p>
              )}
            </div>
          </div>

          <div className="mt-4 overflow-hidden rounded-xl border border-slate-800">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-slate-900">
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500">Date</th>
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500">Question</th>
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500">Task</th>
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500">Words</th>
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500">Band</th>
                  <th className="font-data border-b border-slate-800 px-4 py-2.5 text-xs uppercase tracking-wide text-slate-500"></th>
                </tr>
              </thead>
              <tbody>
                {attempts.map((a, i) => {
                  const q = ALL_QUESTIONS.find((qq) => qq.id === a.questionId);
                  return (
                    <tr key={a.id} className={i % 2 === 0 ? "bg-slate-950" : "bg-slate-900/40"}>
                      <td className="font-data px-4 py-2.5 text-xs text-slate-500">{new Date(a.date).toLocaleDateString()}</td>
                      <td className="font-body px-4 py-2.5 text-slate-200">{q ? q.title : "—"}</td>
                      <td className="font-data px-4 py-2.5 text-xs text-slate-500">Task {a.task}</td>
                      <td className="font-data px-4 py-2.5 text-xs text-slate-500">{a.wordCount}</td>
                      <td className="px-4 py-2.5"><BandPill band={a.overallBand} /></td>
                      <td className="px-4 py-2.5 text-right">
                        <button onClick={() => onOpenAttempt(a)} className="font-body text-xs font-medium text-emerald-400 hover:underline">
                          View
                        </button>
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
   MAIN APP
   ============================================================ */
export default function App() {
  const [screen, setScreen] = useState("tests");
  const [activeQuestion, setActiveQuestion] = useState(null);
  const [currentAttempt, setCurrentAttempt] = useState(null);
  const [attempts, setAttempts] = useState([]);
  const [scoring, setScoring] = useState(false);
  const [scoreError, setScoreError] = useState(null);

  const [activeTest, setActiveTest] = useState(null);
  const [testAttempts, setTestAttempts] = useState([]);
  const [currentTestAttempt, setCurrentTestAttempt] = useState(null);

  useEffect(() => {
    let mounted = true;
    loadAttemptsFromStorage().then((a) => { if (mounted) setAttempts(a); });
    loadTestAttemptsFromStorage().then((a) => { if (mounted) setTestAttempts(a); });
    return () => { mounted = false; };
  }, []);

  function goToTests() {
    setScreen("tests");
    setActiveTest(null);
  }

  function goToBank() {
    setScreen("bank");
    setActiveQuestion(null);
    setScoreError(null);
  }

  function selectQuestion(q) {
    setActiveQuestion(q);
    setScoreError(null);
    setScreen("workbench");
  }

  async function handleSubmit(question, text) {
    setScoreError(null);
    setScoring(true);
    try {
      const graded = await gradeEssay({ taskNum: question.task, question, essayText: text });
      const overallBand = computeOverallBand(graded.criteria);
      const attempt = {
        id: `a-${Date.now()}`,
        questionId: question.id,
        task: question.task,
        date: new Date().toISOString(),
        wordCount: wordCount(text),
        overallBand,
        criteria: graded.criteria,
        strengths: graded.strengths,
        improvements: graded.improvements,
        rewrite: graded.rewrite,
      };
      const next = [attempt, ...attempts];
      setAttempts(next);
      saveAttemptsToStorage(next);
      setCurrentAttempt(attempt);
      setScreen("results");
    } catch (e) {
      setScoreError(e && e.message ? e.message : "Something went wrong while scoring. Please try again.");
    } finally {
      setScoring(false);
    }
  }

  function openAttempt(attempt) {
    setCurrentAttempt(attempt);
    setScreen("results");
  }

  function startTest(test) {
    setActiveTest(test);
    setScreen("testRunner");
  }

  function handleTestComplete(attempt) {
    const next = [attempt, ...testAttempts];
    setTestAttempts(next);
    saveTestAttemptsToStorage(next);
    setCurrentTestAttempt(attempt);
    setScreen("testResults");
  }

  function openTestAttempt(attempt) {
    const test = FULL_TESTS.find((t) => t.id === attempt.testId) || null;
    setActiveTest(test);
    setCurrentTestAttempt(attempt);
    setScreen("testResults");
  }

  const resultQuestion = currentAttempt ? ALL_QUESTIONS.find((q) => q.id === currentAttempt.questionId) : null;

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
        <FullTestResultsScreen
          attempt={currentTestAttempt}
          test={activeTest}
          onBack={goToTests}
          onRetry={goToTests}
          onHistory={() => setScreen("history")}
        />
      )}

      {screen === "bank" && <BankScreen attempts={attempts} onSelectQuestion={selectQuestion} />}

      {screen === "workbench" && activeQuestion && (
        <WorkbenchScreen
          key={activeQuestion.id}
          question={activeQuestion}
          onBack={goToBank}
          onSubmit={handleSubmit}
          scoring={scoring}
          scoreError={scoreError}
        />
      )}

      {screen === "results" && currentAttempt && (
        <ResultsScreen
          attempt={currentAttempt}
          question={resultQuestion}
          onBack={goToBank}
          onRetry={goToBank}
          onHistory={() => setScreen("history")}
        />
      )}

      {screen === "history" && (
        <HistoryScreen
          attempts={attempts}
          testAttempts={testAttempts}
          onOpenAttempt={openAttempt}
          onOpenTestAttempt={openTestAttempt}
          onBack={goToTests}
        />
      )}
    </div>
  );
}

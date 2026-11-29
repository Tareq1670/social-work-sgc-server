// Dev-only: put realistic Bengali content into the DepartmentInfo singleton so
// the public /department-info page can be eyeballed across every tab. Writes
// directly to Mongo (no auth round-trip). Safe to re-run.
//
// Note: this sets content only. It never touches `users`/`faculties` beyond the
// optional enrichment block at the bottom.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const envPath = resolve(process.cwd(), "..", "client", ".env.local");
const uriLine = readFileSync(envPath, "utf8")
  .split(/\r?\n/)
  .find((line) => line.startsWith("MONGODB_URI="));
const uri = uriLine.slice("MONGODB_URI=".length).trim().replace(/^["']|["']$/g, "");

const { MongoClient } = await import("mongodb");
const client = new MongoClient(uri);
await client.connect();
const db = client.db();

const doc = {
  key: "main",
  // ---- ১. প্রধান পরিচিতি ----
  collegeName: "সখিপুর সরকারি কলেজ",
  collegeNameEn: "Sakhipur Govt. College",
  collegeAlias: "সখিপুর সরকারি কলেজ",
  established: "১৯৭২",
  contactAddress: "সখিপুর, টাঙ্গাইল, বাংলাদেশ",
  collegeIntro:
    "১৯৭২ সালে প্রতিষ্ঠিত সখিপুর সরকারি কলেজ শিক্ষা, সংস্কৃতি ও সামাজিক উন্নয়নে অগ্রণী ভূমিকা পালন করে আসছে।",
  collegeStory:
    "স্বাধীনতার পরপরই টাঙ্গাইলের সখিপুর উপজেলায় উচ্চশিক্ষার সুযোগ সৃষ্টির লক্ষ্যে কলেজটি প্রতিষ্ঠিত হয়।\n\nপ্রতিষ্ঠার পর থেকে এটি অঞ্চলের শিক্ষার্থীদের জন্য মানসম্মত শিক্ষা ও নৈতিক মূল্যবোধ বিকাশের কেন্দ্র হয়ে উঠেছে।",
  departmentNameEn: "Department of Social Work",
  departmentTagline: "সমাজ রূপান্তরের জন্য পেশাদার সমাজকর্মী গড়ে তোলা",
  departmentIntro:
    "সমাজকর্ম বিভাগ তত্ত্ব ও মাঠকর্মের সমন্বয়ে সমাজের প্রকৃত সমস্যা বুঝে সমাধানের দক্ষ মানবসম্পদ তৈরি করে।",
  departmentHistory:
    "১৯৯৫ সালে ডিগ্রি (পাস) কোর্সের মাধ্যমে সমাজকর্ম বিভাগের যাত্রা শুরু হয়। ২০০৪ সালে জাতীয় বিশ্ববিদ্যালয়ের অধীনে বি.এস.এস. (অনার্স) এবং ২০০৮ সালে এম.এস.এস. প্রোগ্রাম চালু হয়।\n\nদীর্ঘ পথচলায় বিভাগটি জেলার অন্যতম সক্রিয় সামাজিক গবেষণা কেন্দ্র হিসেবে পরিচিতি লাভ করেছে।",
  vision: "সমতা ও সামাজিক ন্যায় প্রতিষ্ঠায় নিবেদিত দক্ষ সমাজকর্মী সৃষ্টি করা।",
  mission:
    "তাত্ত্বিক শিক্ষার সাথে মাঠকর্ম সংযুক্ত করে বাস্তবভিত্তিক প্রশিক্ষণ নিশ্চিত করা এবং সামাজিক গবেষণায় শিক্ষার্থীদের সম্পৃক্ত করা।",

  // ---- ২. শিক্ষক ও প্রধানদের বাণী ----
  principalMessage: {
    name: "প্রফেসর মো. শামসুল হক",
    designation: "অধ্যক্ষ, সখিপুর সরকারি কলেজ",
    message:
      "শিক্ষাই জাতির মেরুদণ্ড। সমাজকর্ম বিভাগ সেই আলো ছড়িয়ে দিয়ে সমাজের প্রান্তিক মানুষের পাশে দাঁড়ানোর যোগ্য প্রজন্ম গড়ে তুলছে।",
    avatar:
      "https://images.unsplash.com/photo-1560250097-0b93528c311a?fit=crop&w=400&h=400&q=80",
  },
  headMessage: {
    name: "ড. মো. আব্দুল করিম",
    designation: "সহযোগী অধ্যাপক ও বিভাগীয় প্রধান",
    message:
      "আমরা শিক্ষার্থীদের মাঠে কাজ করার মাধ্যমে সমাজ বদলের অংশীদার করি। আমাদের লক্ষ্য—তত্ত্ব নয়, বাস্তব পরিবর্তন।",
    avatar:
      "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?fit=crop&w=400&h=400&q=80",
  },
  facultyIntro:
    "বিভাগে শিক্ষকমণ্ডলী তত্ত্ব, গবেষণা ও মাঠকর্মে অভিজ্ঞ। প্রতিটি শিক্ষকের সাথে সরাসরি যোগাযোগের তথ্য নিচের কার্ডে রয়েছে।",
  facultyNote: "বিভাগের শিক্ষকমণ্ডলীর সর্বশেষ তথ্য নিয়মিত হালনাগাদ করা হয়।",
  supportStaff: [
    {
      name: "মো. রফিকুল ইসলাম",
      designation: "সেমিনার অ্যাসিস্ট্যান্ট",
      message: "সেমিনার লাইব্রেরি ও ক্লাসরুম ব্যবস্থাপনার দায়িত্বে নিয়োজিত।",
      avatar:
        "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?fit=crop&w=400&h=400&q=80",
    },
    {
      name: "সালমা আক্তার",
      designation: "অফিস অ্যাসিস্ট্যান্ট",
      message: "বিভাগীয় অফিসের দৈনন্দিন কার্যক্রম ও নথিপত্র দেখাশোনা করেন।",
      avatar:
        "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?fit=crop&w=400&h=400&q=80",
    },
  ],

  // ---- ৩. একাডেমিক তথ্য ----
  academicIntro:
    "বিভাগ জাতীয় বিশ্ববিদ্যালয়ের অধীনে স্নাতক (অনার্স) ও স্নাতকোত্তর প্রোগ্রাম পরিচালনা করে।",
  programs: [
    {
      name: "বি.এস.এস. (অনার্স) সমাজকর্ম",
      duration: "৪ বছর",
      seats: "৬০",
      description: "আটটি সেমিস্টারে তত্ত্ব, গবেষণা পদ্ধতি ও মাঠকর্মসহ মোট ১৪০ ক্রেডিট।",
    },
    {
      name: "এম.এস.এস. (সমাজকর্ম)",
      duration: "২ বছর",
      seats: "৪০",
      description: "মাঠকর্ম সুপারভিশন ও থিসিসসহ স্নাতকোত্তর প্রোগ্রাম।",
    },
    {
      name: "ডিগ্রি (পাস) কোর্স",
      duration: "৩ বছর",
      seats: "১২০",
      description: "সমাজকর্মকে প্রধান বিষয় হিসেবে নিয়ে তিন বছর মেয়াদি কোর্স।",
    },
  ],
  admissionInfo:
    "ভর্তি অনলাইন আবেদনের মাধ্যমে সম্পন্ন হয়। অনার্সে ভর্তির জন্য উচ্চমাধ্যমিক পরীক্ষায় ন্যূনতম জিপিএ ২.০০ প্রয়োজন। আসন সংরক্ষণ ও মেধাক্রম সংক্রান্ত বিস্তারিত তথ্য ভর্তি বিজ্ঞপ্তিতে প্রকাশিত হয়।",
  curriculum:
    "চার বছরব্যাপী অনার্স কোর্সে সমাজকর্মের ইতিহাস ও দর্শন, সমাজতত্ত্ব, মানুষের বৃদ্ধি ও বিকাশ, কেসওয়ার্ক, গ্রুপওয়ার্ক, কমিউনিটি ডেভেলপমেন্ট, সমাজকল্যাণ প্রশাসন, গবেষণা পদ্ধতি এবং চলমান মাঠকর্ম অন্তর্ভুক্ত।",
  syllabus: [
    {
      title: "প্রথম বর্ষ",
      details:
        "সমাজকর্মের ইতিহাস ও দর্শন · সমাজকল্যাণের ভিত্তি · মানুষের বৃদ্ধি ও বিকাশ · মৌলিক সমাজতত্ত্ব",
    },
    {
      title: "দ্বিতীয় বর্ষ",
      details: "কেসওয়ার্ক ও গ্রুপওয়ার্ক · সমাজনীতি · সামাজিক পরিসংখ্যান · সামাজিক সমস্যা বিশ্লেষণ",
    },
    {
      title: "তৃতীয় বর্ষ",
      details: "কমিউনিটি ডেভেলপমেন্ট · সমাজকল্যাণ প্রশাসন · সামাজিক গবেষণা পদ্ধতি · মাঠকর্ম-১",
    },
    {
      title: "চতুর্থ বর্ষ",
      details: "গবেষণা মনোগ্রাফ · মাঠকর্ম-২ ও ইন্টার্নশিপ · সমাজকর্মের বিশেষায়িত ক্ষেত্র",
    },
  ],
  academicCalendar:
    "ক্লাস ও পরীক্ষার পূর্ণ সময়সূচি বিভাগীয় নোটিশ বোর্ডে প্রকাশিত হয়। প্রতি বর্ষে ইনকোর্স মূল্যায়নের জন্য তিনটি সেমিস্টার পরীক্ষা অনুষ্ঠিত হয়।",

  // ---- ৪. অবকাঠামো ও সুযোগ-সুবিধা ----
  facilitiesIntro: "বিভাগের নিজস্ব সেমিনার লাইব্রেরি, আইটি ল্যাব ও মাল্টিমিডিয়া ক্লাসরুম রয়েছে।",
  facilities: [
    "সেমিনার লাইব্রেরি",
    "আইটি ও কম্পিউটার ল্যাব",
    "মাল্টিমিডিয়া ক্লাসরুম",
    "মাঠকর্ম সুপারভিশন সেল",
    "সেমিনার হল",
  ],
  facilityCards: [
    {
      title: "সেমিনার লাইব্রেরি",
      description: "৩,২০০-এর বেশি বই, ১২টি জাতীয় ও আন্তর্জাতিক জার্নাল এবং নিরিবিলি পড়ার কক্ষ।",
      image:
        "https://images.unsplash.com/photo-1521587760476-6c12a4b040da?fit=crop&w=900&h=600&q=80",
    },
    {
      title: "আইটি ও কম্পিউটার ল্যাব",
      description: "২০টি ডেস্কটপ, ব্রডব্যান্ড ইন্টারনেট এবং সামাজিক গবেষণা সফটওয়্যার (SPSS)।",
      image:
        "https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?fit=crop&w=900&h=600&q=80",
    },
    {
      title: "মাল্টিমিডিয়া ক্লাসরুম",
      description: "প্রজেক্টর ও সাউন্ড সিস্টেমসহ আধুনিক শ্রেণিকক্ষ, স্লাইড উপস্থাপনার সুবিধা।",
      image:
        "https://images.unsplash.com/photo-1580582932707-520aed937b7b?fit=crop&w=900&h=600&q=80",
    },
    {
      title: "মাঠকর্ম সুপারভিশন সেল",
      description: "শিক্ষার্থীদের মাঠকর্ম তত্ত্বাবধান ও প্রতিবেদন মূল্যায়নের জন্য আলাদা কক্ষ।",
      image:
        "https://images.unsplash.com/photo-1552664730-d307ca884978?fit=crop&w=900&h=600&q=80",
    },
  ],
  researchPublications:
    "বিভাগ প্রতি বছর 'সমাজকর্ম পর্যালোচনা' শিরোনামে একটি বিভাগীয় জার্নাল প্রকাশ করে। শিক্ষকমণ্ডলী জাতীয় ও আন্তর্জাতিক জার্নালে সামাজিক সমস্যা, লিঙ্গ সমতা ও দারিদ্র্য নিয়ে গবেষণা প্রবন্ধ প্রকাশ করে থাকেন।",
  practicalTraining:
    "প্রতি বর্ষের শিক্ষার্থীরা নির্ধারিত এনজিও, হাসপাতাল ও কমিউনিটি সংগঠনে মাঠকর্ম করে এবং তত্ত্বাবধায়কের কাছে প্রতিবেদন জমা দেয়। চতুর্থ বর্ষে সম্পূর্ণ সেমিস্টারব্যাপী ইন্টার্নশিপ বাধ্যতামূলক।",
  careerOutcomes:
    "স্নাতকরা সরকারি-বেসরকারি উন্নয়ন সংস্থা, এনজিও, জাতিসংঘ সংস্থা, গবেষণা প্রতিষ্ঠান, শিক্ষা ও স্বাস্থ্যসেবা খাতে কর্মসংস্থানের সুযোগ পায়। অনেকে SAM, SAA ও শিক্ষক নিবন্ধন পরীক্ষায় অংশ নেন।",

  // ---- ৫. সহ-শিক্ষা কার্যক্রম ----
  clubs: [
    { title: "সমাজকল্যাণ ক্লাব", description: "সামাজিক সেবা, রক্তদান ও দুর্যোগকালীন সহায়তা কার্যক্রম পরিচালনা করে।" },
    { title: "ডিবেটিং ক্লাব", description: "নিয়মিত বিতর্ক প্রতিযোগিতা ও আন্তঃকলেজ বিতর্কে বিভাগের প্রতিনিধিত্ব।" },
    { title: "কালচারাল ক্লাব", description: "নববর্ষ, বসন্ত উৎসব ও সাংস্কৃতিক সন্ধ্যার আয়োজন করে।" },
    { title: "রিসার্চ সোসাইটি", description: "শিক্ষার্থীদের গবেষণা প্রকল্প ও সেমিনার পেপার উপস্থাপনায় উৎসাহ দেয়।" },
  ],
  annualEvents: [
    { title: "নবীন বরণ", description: "প্রতি শিক্ষাবর্ষের শুরুতে প্রথম বর্ষের শিক্ষার্থীদের বরণ করে নেওয়া হয়।" },
    { title: "বিদায় সংবর্ধনা", description: "চূড়ান্ত বর্ষের শিক্ষার্থীদের জন্য আনুষ্ঠানিক বিদায় ও ক্রেস্ট প্রদান।" },
    { title: "বার্ষিক শিক্ষা সফর", description: "মাঠপর্যায়ের সংস্থা ও ঐতিহাসিক স্থান পরিদর্শন।" },
    { title: "সেমিনার ও ওয়ার্কশপ", description: "সমাজকর্মের চলমান ইস্যুতে বিশেষজ্ঞদের অংশগ্রহণে কর্মশালা ও সেমিনার পেপার প্রেজেন্টেশন।" },
  ],
  achievements: [
    { title: "জাতীয় বিশ্ববিদ্যালয়ে কৃতিত্ব", description: "ধারাবাহিকভাবে অনার্স পরীক্ষায় ঈর্ষণীয় ফলাফল ও সিজিপিএ ৩.৭৫+ অর্জন।" },
    { title: "আন্তঃকলেজ বিতর্ক চ্যাম্পিয়ন", description: "জেলা পর্যায়ে আন্তঃকলেজ বিতর্ক প্রতিযোগিতায় চ্যাম্পিয়ন।" },
    { title: "সেরা কমিউনিটি প্রকল্প পুরস্কার", description: "মাঠকর্ম প্রকল্পের জন্য এনজিও কর্তৃক স্বীকৃতি।" },
  ],

  // ---- ৬. নোটিশ ও যোগাযোগ ----
  noticeBoardTitle: "সাম্প্রতিক নোটিশ",
  noticeBoardNote: "ক্লাস বাতিল, অ্যাসাইনমেন্ট সাবমিশন ও রুটিন পরিবর্তনের তথ্য এখানে দেখা যাবে।",
  departmentBuilding: "সমাজবিজ্ঞান ভবন (২য় তলা)",
  departmentRoom: "কক্ষ নং ২০৪",
  officeHours: "রবি–বৃহস্পতি, সকাল ১০টা – দুপুর ২টা",
  mapEmbedUrl:
    "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d14542.0!2d90.0833!3d24.3167!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x0%3A0x0!2zMjTCsDE5JzAwLjAiTiA5MMKwMDUnMDAuMCJF!5e0!3m2!1sen!2sbd!4v1700000000000",
  socialLinks: [
    { name: "ফেসবুক পেজ", designation: "অফিশিয়াল", value: "https://www.facebook.com/" },
    { name: "ইউটিউব চ্যানেল", designation: "ক্লাস রেকর্ডিং", value: "https://www.youtube.com/" },
  ],
  // ---- ইন্টারেক্টিভ এলিমেন্ট ও মিডিয়া ----
  // Mixed aspect ratios on purpose: the public page renders these in a masonry
  // grid, so tall and wide items are what make it read as a real gallery.
  gallery: [
    { url: "https://images.unsplash.com/photo-1523050854058-8df90110c9f1?fit=crop&w=1200&q=80", caption: "বার্ষিক সমাবেশ ও সেমিনার", type: "image" },
    { url: "https://images.unsplash.com/photo-1524178232363-1fb2b075b655?fit=crop&w=900&q=80", caption: "শ্রেণিকক্ষের পাঠদান", type: "image" },
    { url: "https://images.unsplash.com/photo-1541339907198-e08756dedf3f?fit=crop&w=900&q=80", caption: "ক্যাম্পাস প্রাঙ্গণ", type: "image" },
    { url: "https://images.unsplash.com/photo-1517486808906-6ca8b3f04846?fit=crop&w=1200&q=80", caption: "মাঠকর্ম ও কমিউনিটি ভিজিট", type: "image" },
    { url: "https://images.unsplash.com/photo-1522202176988-66273c2fd55f?fit=crop&w=900&q=80", caption: "গ্রুপ স্টাডি সেশন", type: "image" },
    { url: "https://images.unsplash.com/photo-1531482615713-2afd69097998?fit=crop&w=900&q=80", caption: "সেমিনার লাইব্রেরি", type: "image" },
    { url: "https://images.unsplash.com/photo-1475721027785-f74eccf877e2?fit=crop&w=1200&q=80", caption: "নবীন বরণ", type: "image" },
    { url: "https://images.unsplash.com/photo-1523580494863-6f3031224c94?fit=crop&w=900&q=80", caption: "সাংস্কৃতিক সন্ধ্যা", type: "image" },
  ],
  testimonials: [
    { name: "সাদিয়া আফরিন", batch: "৪র্থ বর্ষ", message: "মাঠকর্ম আমাদের শুধু পড়াশোনা নয়, মানুষের সাথে কাজ করতে শিখিয়েছে।", avatar: "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?fit=crop&w=200&h=200&q=80" },
    { name: "মেহেদী হাসান", batch: "প্রাক্তন, ২০১৯", message: "এই বিভাগের শিক্ষকদের নির্দেশনা আমাকে জাতীয় পর্যায়ে প্রতিযোগিতা জেতার সাহস দিয়েছে।", avatar: "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?fit=crop&w=200&h=200&q=80" },
    { name: "তাসনিম জাহান", batch: "২য় বর্ষ", message: "সেমিনার লাইব্রেরি ও শ্রেণিকক্ষের পরিবেশ পড়াশোনায় অন্যরকম উৎসাহ যোগায়।", avatar: "https://images.unsplash.com/photo-1487412720507-e7ab37603c6f?fit=crop&w=200&h=200&q=80" },
  ],
  stats: [
    { label: "মোট ব্যাচ", value: "২৬" },
    { label: "সেমিনার লাইব্রেরির বই", value: "৩,২০০+" },
    { label: "মাঠকর্ম পার্টনার", value: "১৪" },
    { label: "অভিজ্ঞ শিক্ষক", value: "১২" },
  ],

  // ---- প্রশ্নোত্তর ও দ্রুত সহায়তা ----
  faqs: [
    {
      group: "ভর্তি",
      question: "অনার্সে ভর্তির ন্যূনতম যোগ্যতা কী?",
      answer: "উচ্চমাধ্যমিক পরীক্ষায় ন্যূনতম জিপিএ ২.০০ এবং সমাজকর্ম/সমাজবিজ্ঞান বিষয়ে ভালো ফল থাকলে অগ্রাধিকার পাবেন।",
    },
    { group: "ভর্তি", question: "ভর্তি আবেদন কীভাবে করব?", answer: "জাতীয় বিশ্ববিদ্যালয়ের অনলাইন ভর্তি পোর্টালে আবেদন করতে হবে; বিস্তারিত বিভাগীয় নোটিশে প্রকাশিত হয়।" },
    {
      group: "পরীক্ষা",
      question: "ইনকোর্স পরীক্ষার মান কীভাবে নির্ধারিত হয়?",
      answer: "মোট ১০০ নম্বরের মধ্যে ইনকোর্স ৩০ ও চূড়ান্ত পরীক্ষা ৭০ নম্বরের হয়। ইনকোর্স অংশ উপস্থিতি, অ্যাসাইনমেন্ট ও উপস্থাপনার মাধ্যমে মূল্যায়ন করা হয়।",
    },
    { group: "পরীক্ষা", question: "রেজাল্ট কাউন্টিং কেমন?", answer: "প্রতিটি সেমিস্টারের গ্রেড পয়েন্ট ও ক্রেডিট গুণ করে সিজিপিএ হিসাব করা হয়।" },
    {
      group: "লাইব্রেরি",
      question: "সেমিনার লাইব্রেরি থেকে বই কীভাবে নেওয়া যায়?",
      answer: "শিক্ষার্থী পরিচয়পত্র দেখিয়ে সেমিনার অ্যাসিস্ট্যান্টের কাছ থেকে সর্বোচ্চ ১৪ দিনের জন্য বই নেওয়া যায়।",
    },
    { group: "লাইব্রেরি", question: "জরিমানা কত?", answer: "নির্ধারিত সময়ের পর প্রতিদিন ৫ টাকা জরিমানা ধার্য হয়।" },
  ],
  queryFormNote:
    "ভর্তি, পরীক্ষা বা বিভাগীয় যেকোনো তথ্যের জন্য নিচের ফর্মটি পূরণ করুন। 'মেইলে পাঠান' চাপলে আপনার মেইল অ্যাপে বার্তাটি তৈরি হবে।",
  queryRecipient: "socialwork@sakhipurcollege.edu.bd",

  // Real campus imagery so the gallery / hero / profile slots render on first
  // load instead of showing empty placeholders. Admins can replace any of these
  // through the dashboard's ImageUpload fields.
  coverImages: [
    "https://images.unsplash.com/photo-1541339907198-e08756dedf3f?fit=crop&w=1600&q=80",
    "https://images.unsplash.com/photo-1562774053-701939374585?fit=crop&w=900&q=80",
    "https://images.unsplash.com/photo-1523050854058-8df90110c9f1?fit=crop&w=900&q=80",
  ],
};

await db.collection("departmentinfos").updateOne(
  { key: "main" },
  { $set: doc, $setOnInsert: { createdAt: new Date() } },
  { upsert: true }
);
console.log("upserted department info");

await client.close();

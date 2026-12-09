import type { LangCode, Localized } from "./types";

/**
 * Patient-facing strings for the medicine guide.
 *
 * DRAFT: machine-assisted translations. Every string must be reviewed by a
 * native speaker and a pharmacist before real-world use. The structure is
 * deliberately simple (key → per-language text with {placeholders}) so that a
 * BHASHINI-backed provider or a professional translation file can replace it.
 */
export const LANGUAGE_META: Record<
  LangCode,
  { label: string; english: string; speech: string }
> = {
  en: { label: "English", english: "English", speech: "en-IN" },
  hi: { label: "हिंदी", english: "Hindi", speech: "hi-IN" },
  bn: { label: "বাংলা", english: "Bengali", speech: "bn-IN" },
  ta: { label: "தமிழ்", english: "Tamil", speech: "ta-IN" },
  te: { label: "తెలుగు", english: "Telugu", speech: "te-IN" },
  mr: { label: "मराठी", english: "Marathi", speech: "mr-IN" },
};

const S = {
  guideTitle: {
    en: "My Medicine Guide",
    hi: "मेरी दवा गाइड",
    bn: "আমার ওষুধ নির্দেশিকা",
    ta: "என் மருந்து வழிகாட்டி",
    te: "నా మందుల గైడ్",
    mr: "माझे औषध मार्गदर्शक",
  },
  guideSubtitle: {
    en: "Made from your prescription and pharmacy bill",
    hi: "आपके पर्चे और दवा के बिल से तैयार",
    bn: "আপনার প্রেসক্রিপশন ও ওষুধের বিল থেকে তৈরি",
    ta: "உங்கள் மருந்துச் சீட்டு மற்றும் மருந்தக பில்லிலிருந்து தயாரிக்கப்பட்டது",
    te: "మీ ప్రిస్క్రిప్షన్ మరియు ఫార్మసీ బిల్లు నుండి తయారు చేయబడింది",
    mr: "तुमच्या प्रिस्क्रिप्शन आणि औषधांच्या बिलावरून तयार",
  },
  morning: { en: "Morning", hi: "सुबह", bn: "সকাল", ta: "காலை", te: "ఉదయం", mr: "सकाळ" },
  afternoon: { en: "Afternoon", hi: "दोपहर", bn: "দুপুর", ta: "மதியம்", te: "మధ్యాహ్నం", mr: "दुपार" },
  night: { en: "Night", hi: "रात", bn: "রাত", ta: "இரவு", te: "రాత్రి", mr: "रात्र" },
  beforeFood: {
    en: "Before food",
    hi: "खाने से पहले",
    bn: "খাবারের আগে",
    ta: "உணவுக்கு முன்",
    te: "భోజనానికి ముందు",
    mr: "जेवणापूर्वी",
  },
  afterFood: {
    en: "After food",
    hi: "खाने के बाद",
    bn: "খাবারের পরে",
    ta: "உணவுக்குப் பின்",
    te: "భోజనం తర్వాత",
    mr: "जेवणानंतर",
  },
  withFood: {
    en: "With food",
    hi: "खाने के साथ",
    bn: "খাবারের সঙ্গে",
    ta: "உணவுடன்",
    te: "భోజనంతో",
    mr: "जेवणासोबत",
  },
  emptyStomach: {
    en: "Empty stomach",
    hi: "खाली पेट",
    bn: "খালি পেটে",
    ta: "வெறும் வயிற்றில்",
    te: "ఖాళీ కడుపుతో",
    mr: "उपाशीपोटी",
  },
  anyTime: {
    en: "Food does not matter",
    hi: "खाने से फ़र्क नहीं पड़ता",
    bn: "খাবারের সঙ্গে সম্পর্ক নেই",
    ta: "உணவைப் பொருட்படுத்தாமல்",
    te: "భోజనంతో సంబంధం లేదు",
    mr: "जेवणाशी संबंध नाही",
  },
  atBedtime: {
    en: "At bedtime",
    hi: "सोते समय",
    bn: "ঘুমানোর আগে",
    ta: "தூங்கும் முன்",
    te: "నిద్రపోయే ముందు",
    mr: "झोपताना",
  },
  onlyWhenNeeded: {
    en: "Only when needed (SOS)",
    hi: "सिर्फ़ ज़रूरत पड़ने पर (SOS)",
    bn: "শুধু প্রয়োজনে (SOS)",
    ta: "தேவைப்படும்போது மட்டும் (SOS)",
    te: "అవసరమైనప్పుడు మాత్రమే (SOS)",
    mr: "फक्त गरज असेल तेव्हा (SOS)",
  },
  maxPerDay: {
    en: "Not more than {n} in a day",
    hi: "एक दिन में {n} से ज़्यादा नहीं",
    bn: "দিনে {n}-এর বেশি নয়",
    ta: "ஒரு நாளில் {n}-க்கு மேல் வேண்டாம்",
    te: "రోజుకు {n} కంటే ఎక్కువ వద్దు",
    mr: "दिवसातून {n} पेक्षा जास्त नाही",
  },
  forDays: {
    en: "For {n} days",
    hi: "{n} दिन तक",
    bn: "{n} দিন",
    ta: "{n} நாட்கள்",
    te: "{n} రోజులు",
    mr: "{n} दिवस",
  },
  untilAdvised: {
    en: "Continue until your doctor says",
    hi: "डॉक्टर के कहने तक जारी रखें",
    bn: "ডাক্তার না বলা পর্যন্ত চালিয়ে যান",
    ta: "மருத்துவர் சொல்லும் வரை தொடரவும்",
    te: "వైద్యుడు చెప్పే వరకు కొనసాగించండి",
    mr: "डॉक्टर सांगेपर्यंत चालू ठेवा",
  },
  unit_tablet: { en: "tablet", hi: "गोली", bn: "ট্যাবলেট", ta: "மாத்திரை", te: "మాత్ర", mr: "गोळी" },
  unit_capsule: { en: "capsule", hi: "कैप्सूल", bn: "ক্যাপসুল", ta: "கேப்ஸ்யூல்", te: "క్యాప్సూల్", mr: "कॅप्सूल" },
  unit_ml: { en: "ml", hi: "मि.ली.", bn: "মি.লি.", ta: "மி.லி.", te: "మి.లీ.", mr: "मि.ली." },
  unit_dose: { en: "dose", hi: "खुराक", bn: "ডোজ", ta: "டோஸ்", te: "డోస్", mr: "डोस" },
  notInList: {
    en: "Not in DoseVeda's medicine list yet — ask your pharmacist what this medicine is for.",
    hi: "यह दवा अभी DoseVeda की सूची में नहीं है — यह किस लिए है, अपने फार्मासिस्ट से पूछें।",
    bn: "এই ওষুধটি এখনও DoseVeda-র তালিকায় নেই — এটি কীসের জন্য, আপনার ফার্মাসিস্টকে জিজ্ঞাসা করুন।",
    ta: "இந்த மருந்து இன்னும் DoseVeda பட்டியலில் இல்லை — இது எதற்காக என்று உங்கள் மருந்தாளரிடம் கேளுங்கள்.",
    te: "ఈ మందు ఇంకా DoseVeda జాబితాలో లేదు — ఇది దేనికో మీ ఫార్మసిస్ట్‌ను అడగండి.",
    mr: "हे औषध अजून DoseVeda च्या यादीत नाही — ते कशासाठी आहे हे तुमच्या फार्मासिस्टला विचारा.",
  },
  doseNotSet: {
    en: "Dose not written — ask your pharmacist or doctor how to take this.",
    hi: "खुराक लिखी नहीं है — इसे कैसे लेना है, फार्मासिस्ट या डॉक्टर से पूछें।",
    bn: "ডোজ লেখা নেই — কীভাবে খাবেন, ফার্মাসিস্ট বা ডাক্তারকে জিজ্ঞাসা করুন।",
    ta: "அளவு குறிப்பிடப்படவில்லை — எப்படி எடுப்பது என்று மருந்தாளர் அல்லது மருத்துவரிடம் கேளுங்கள்.",
    te: "మోతాదు రాయలేదు — ఎలా వాడాలో ఫార్మసిస్ట్ లేదా డాక్టర్‌ను అడగండి.",
    mr: "डोस लिहिलेला नाही — हे कसे घ्यायचे ते फार्मासिस्ट किंवा डॉक्टरांना विचारा.",
  },
  stripBack: {
    en: "Back of the strip",
    hi: "पत्ते का पिछला हिस्सा",
    bn: "স্ট্রিপের পেছনের দিক",
    ta: "அட்டையின் பின்பக்கம்",
    te: "స్ట్రిప్ వెనుక భాగం",
    mr: "पट्टीची मागची बाजू",
  },
  bottleLabel: {
    en: "Bottle label · measuring cup",
    hi: "बोतल का लेबल · नापने का कप",
    bn: "বোতলের লেবেল · মাপার কাপ",
    ta: "பாட்டில் லேபிள் · அளவு கோப்பை",
    te: "సీసా లేబుల్ · కొలత కప్పు",
    mr: "बाटलीचे लेबल · मापाचा कप",
  },
  inhalerLabel: {
    en: "Inhaler label",
    hi: "इनहेलर का लेबल",
    bn: "ইনহেলারের লেবেল",
    ta: "இன்ஹேலர் லேபிள்",
    te: "ఇన్‌హేలర్ లేబుల్",
    mr: "इनहेलरचे लेबल",
  },
  yourStripPhoto: {
    en: "Photo of your strip",
    hi: "आपके पत्ते की फ़ोटो",
    bn: "আপনার স্ট্রিপের ছবি",
    ta: "உங்கள் அட்டையின் புகைப்படம்",
    te: "మీ స్ట్రిప్ ఫోటో",
    mr: "तुमच्या पट्टीचा फोटो",
  },
  unit_puff: { en: "puff", hi: "पफ", bn: "পাফ", ta: "பஃப்", te: "పఫ్", mr: "पफ" },
  whatFor: {
    en: "What it is for",
    hi: "यह किस लिए है",
    bn: "এটি কীসের জন্য",
    ta: "இது எதற்காக",
    te: "ఇది దేనికి",
    mr: "हे कशासाठी आहे",
  },
  important: {
    en: "Important",
    hi: "ज़रूरी बातें",
    bn: "জরুরি কথা",
    ta: "முக்கியமானவை",
    te: "ముఖ్యమైనవి",
    mr: "महत्त्वाचे",
  },
  whenToTake: {
    en: "When to take",
    hi: "कब लें",
    bn: "কখন খাবেন",
    ta: "எப்போது எடுக்க வேண்டும்",
    te: "ఎప్పుడు తీసుకోవాలి",
    mr: "केव्हा घ्यावे",
  },
  scheduleH: {
    en: "Prescription-only medicine (Schedule H)",
    hi: "केवल पर्चे पर मिलने वाली दवा (शेड्यूल H)",
    bn: "শুধু প্রেসক্রিপশনে পাওয়া ওষুধ (শিডিউল H)",
    ta: "மருந்துச் சீட்டுடன் மட்டுமே கிடைக்கும் மருந்து (அட்டவணை H)",
    te: "ప్రిస్క్రిప్షన్‌తో మాత్రమే లభించే మందు (షెడ్యూల్ H)",
    mr: "फक्त प्रिस्क्रिप्शनवर मिळणारे औषध (शेड्यूल H)",
  },
  scheduleH1: {
    en: "Strictly prescription-only medicine (Schedule H1)",
    hi: "सख़्ती से केवल पर्चे पर मिलने वाली दवा (शेड्यूल H1)",
    bn: "কঠোরভাবে শুধু প্রেসক্রিপশনে পাওয়া ওষুধ (শিডিউল H1)",
    ta: "கண்டிப்பாக மருந்துச் சீட்டுடன் மட்டும் கிடைக்கும் மருந்து (அட்டவணை H1)",
    te: "కఠినంగా ప్రిస్క్రిప్షన్‌తో మాత్రమే లభించే మందు (షెడ్యూల్ H1)",
    mr: "काटेकोरपणे फक्त प्रिस्क्रिप्शनवर मिळणारे औषध (शेड्यूल H1)",
  },
  illustrative: {
    en: "Drawing is illustrative — match it with the strip in your hand",
    hi: "चित्र केवल उदाहरण है — अपने हाथ की पत्ती से मिलाएं",
    bn: "ছবিটি শুধু উদাহরণ — হাতের স্ট্রিপের সঙ্গে মিলিয়ে নিন",
    ta: "படம் விளக்கத்துக்கு மட்டும் — உங்கள் கையில் உள்ள அட்டையுடன் ஒப்பிடவும்",
    te: "చిత్రం ఉదాహరణ మాత్రమే — మీ చేతిలోని స్ట్రిప్‌తో సరిపోల్చండి",
    mr: "चित्र फक्त उदाहरणादाखल आहे — हातातील पट्टीशी जुळवून पाहा",
  },
  addPhoto: {
    en: "Add photo of your strip",
    hi: "अपनी पत्ती की फ़ोटो जोड़ें",
    bn: "আপনার স্ট্রিপের ছবি যোগ করুন",
    ta: "உங்கள் மாத்திரை அட்டையின் புகைப்படத்தைச் சேர்க்கவும்",
    te: "మీ స్ట్రిప్ ఫోటో జోడించండి",
    mr: "तुमच्या पट्टीचा फोटो जोडा",
  },
  photoOnDevice: {
    en: "Photo stays on this device",
    hi: "फ़ोटो इसी डिवाइस पर रहती है",
    bn: "ছবি এই ডিভাইসেই থাকে",
    ta: "புகைப்படம் இந்தச் சாதனத்திலேயே இருக்கும்",
    te: "ఫోటో ఈ పరికరంలోనే ఉంటుంది",
    mr: "फोटो याच डिव्हाइसवर राहतो",
  },
  genericSubstitute: {
    en: "Generic medicine — same salt and strength as {brand}",
    hi: "जेनेरिक दवा — {brand} जैसा ही साल्ट और मात्रा",
    bn: "জেনেরিক ওষুধ — {brand}-এর মতোই একই উপাদান ও মাত্রা",
    ta: "ஜெனரிக் மருந்து — {brand} போன்றே அதே உப்பு மற்றும் அளவு",
    te: "జెనరిక్ మందు — {brand} లాగే అదే సాల్ట్ మరియు మోతాదు",
    mr: "जेनेरिक औषध — {brand} सारखेच घटक आणि प्रमाण",
  },
  janAushadhiAvailable: {
    en: "A cheaper Jan Aushadhi generic with the same salt exists (code {code})",
    hi: "इसी साल्ट वाली सस्ती जन औषधि जेनेरिक दवा उपलब्ध है (कोड {code})",
    bn: "একই উপাদানের সস্তা জন ঔষধি জেনেরিক ওষুধ পাওয়া যায় (কোড {code})",
    ta: "இதே உப்புள்ள மலிவான ஜன் ஔஷதி ஜெனரிக் மருந்து உள்ளது (குறியீடு {code})",
    te: "అదే సాల్ట్‌తో చవకైన జన్ ఔషధి జెనరిక్ మందు అందుబాటులో ఉంది (కోడ్ {code})",
    mr: "याच घटकाचे स्वस्त जन औषधी जेनेरिक औषध उपलब्ध आहे (कोड {code})",
  },
  draftNotice: {
    en: "Draft text — awaiting pharmacist and language review",
    hi: "मसौदा पाठ — फ़ार्मासिस्ट और भाषा समीक्षा बाकी",
    bn: "খসড়া লেখা — ফার্মাসিস্ট ও ভাষা পর্যালোচনা বাকি",
    ta: "வரைவு உரை — மருந்தாளர் மற்றும் மொழி சரிபார்ப்பு நிலுவையில்",
    te: "ముసాయిదా పాఠ్యం — ఫార్మసిస్ట్ మరియు భాషా సమీక్ష పెండింగ్‌లో ఉంది",
    mr: "मसुदा मजकूर — फार्मासिस्ट आणि भाषा पुनरावलोकन बाकी",
  },
  disclaimer: {
    en: "This guide helps you follow your doctor's advice — it does not replace it. If anything is unclear, ask your doctor or pharmacist.",
    hi: "यह गाइड डॉक्टर की सलाह मानने में मदद करती है — उसकी जगह नहीं लेती। कुछ भी साफ़ न हो तो डॉक्टर या फ़ार्मासिस्ट से पूछें।",
    bn: "এই নির্দেশিকা ডাক্তারের পরামর্শ মেনে চলতে সাহায্য করে — তার বিকল্প নয়। কিছু অস্পষ্ট হলে ডাক্তার বা ফার্মাসিস্টকে জিজ্ঞাসা করুন।",
    ta: "இந்த வழிகாட்டி மருத்துவரின் அறிவுரையைப் பின்பற்ற உதவுகிறது — அதற்கு மாற்று அல்ல. ஏதேனும் தெளிவில்லை என்றால் மருத்துவர் அல்லது மருந்தாளரிடம் கேளுங்கள்.",
    te: "ఈ గైడ్ వైద్యుడి సలహాను పాటించడంలో సహాయపడుతుంది — దానికి ప్రత్యామ్నాయం కాదు. ఏదైనా అర్థం కాకపోతే వైద్యుడిని లేదా ఫార్మసిస్ట్‌ను అడగండి.",
    mr: "हे मार्गदर्शक डॉक्टरांचा सल्ला पाळण्यास मदत करते — त्याची जागा घेत नाही. काही स्पष्ट नसल्यास डॉक्टर किंवा फार्मासिस्टला विचारा.",
  },
  print: {
    en: "Print / Save PDF",
    hi: "प्रिंट / PDF सेव करें",
    bn: "প্রিন্ট / PDF সেভ",
    ta: "அச்சிடு / PDF சேமி",
    te: "ప్రింట్ / PDF సేవ్",
    mr: "प्रिंट / PDF जतन करा",
  },
  share: {
    en: "Share on WhatsApp",
    hi: "व्हाट्सऐप पर भेजें",
    bn: "হোয়াটসঅ্যাপে পাঠান",
    ta: "வாட்ஸ்அப்பில் பகிர்",
    te: "వాట్సాప్‌లో షేర్ చేయండి",
    mr: "व्हॉट्सॲपवर पाठवा",
  },
  readAloud: {
    en: "Read aloud",
    hi: "पढ़कर सुनाएं",
    bn: "পড়ে শোনান",
    ta: "உரக்கப் படி",
    te: "చదివి వినిపించు",
    mr: "वाचून दाखवा",
  },
  stopReading: {
    en: "Stop",
    hi: "रोकें",
    bn: "থামান",
    ta: "நிறுத்து",
    te: "ఆపు",
    mr: "थांबवा",
  },
  supplyShort: {
    en: "Pharmacy gave {billed}; the full course needs {needed}. You may run out on day {day}.",
    hi: "दुकान ने {billed} दिए; पूरे कोर्स के लिए {needed} चाहिए। दिन {day} को दवा खत्म हो सकती है।",
    bn: "দোকান দিয়েছে {billed}টি; পুরো কোর্সে লাগবে {needed}টি। {day} নম্বর দিনে ওষুধ ফুরিয়ে যেতে পারে।",
    ta: "மருந்தகம் {billed} கொடுத்தது; முழு காலத்துக்கு {needed} தேவை. {day}-ஆம் நாளில் தீர்ந்துவிடலாம்.",
    te: "ఫార్మసీ {billed} ఇచ్చింది; పూర్తి కోర్సుకు {needed} కావాలి. {day}వ రోజున అయిపోవచ్చు.",
    mr: "दुकानाने {billed} दिल्या; पूर्ण कोर्ससाठी {needed} लागतील. दिवस {day} ला औषध संपू शकते.",
  },
  perDay: {
    en: "{n} per day",
    hi: "रोज़ {n}",
    bn: "দিনে {n}",
    ta: "நாளொன்றுக்கு {n}",
    te: "రోజుకు {n}",
    mr: "दररोज {n}",
  },
  medicinesCount: {
    en: "{n} medicines",
    hi: "{n} दवाएं",
    bn: "{n}টি ওষুধ",
    ta: "{n} மருந்துகள்",
    te: "{n} మందులు",
    mr: "{n} औषधे",
  },
  savingsNote: {
    en: "Choosing generics saved about ₹{amount} on this bill (illustrative prices)",
    hi: "जेनेरिक दवा लेने से इस बिल पर लगभग ₹{amount} की बचत हुई (उदाहरण के लिए कीमतें)",
    bn: "জেনেরিক ওষুধ নেওয়ায় এই বিলে প্রায় ₹{amount} সাশ্রয় হয়েছে (উদাহরণমূলক দাম)",
    ta: "ஜெனரிக் மருந்துகளைத் தேர்ந்தெடுத்ததால் இந்த பில்லில் சுமார் ₹{amount} சேமிக்கப்பட்டது (விளக்க விலைகள்)",
    te: "జెనరిక్ మందులు ఎంచుకోవడం వల్ల ఈ బిల్లులో సుమారు ₹{amount} ఆదా అయింది (ఉదాహరణ ధరలు)",
    mr: "जेनेरिक औषधे निवडल्यामुळे या बिलावर सुमारे ₹{amount} ची बचत झाली (उदाहरणार्थ किमती)",
  },
  patientLabel: { en: "Patient", hi: "मरीज़", bn: "রোগী", ta: "நோயாளி", te: "రోగి", mr: "रुग्ण" },
  dateLabel: { en: "Date", hi: "तारीख", bn: "তারিখ", ta: "தேதி", te: "తేదీ", mr: "दिनांक" },
  pharmacistLabel: {
    en: "Pharmacist",
    hi: "फ़ार्मासिस्ट",
    bn: "ফার্মাসিস্ট",
    ta: "மருந்தாளர்",
    te: "ఫార్మసిస్ట్",
    mr: "फार्मासिस्ट",
  },
  textSize: {
    en: "Text size",
    hi: "अक्षर का आकार",
    bn: "লেখার আকার",
    ta: "எழுத்து அளவு",
    te: "అక్షర పరిమాణం",
    mr: "अक्षरांचा आकार",
  },
} satisfies Record<string, Localized>;

export type StringKey = keyof typeof S;

export function t(
  lang: LangCode,
  key: StringKey,
  vars?: Record<string, string | number>,
): string {
  const entry = S[key] as Localized;
  let text = entry[lang] ?? entry.en;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      text = text.split(`{${k}}`).join(String(v));
    }
  }
  return text;
}

/** Used by tests to ensure every key has all six languages. */
export const ALL_STRINGS = S as Record<string, Localized>;

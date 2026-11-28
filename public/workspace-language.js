// English is the source locale. Each row contains the Hindi and Marathi translations.
const rows = `
Opening your counter…|आपका काउंटर खुल रहा है…|तुमचे काउंटर उघडत आहे…
Counter unavailable|काउंटर उपलब्ध नहीं है|काउंटर उपलब्ध नाही
Retry|फिर कोशिश करें|पुन्हा प्रयत्न करा
Create fresh demo|नया डेमो बनाएं|नवीन डेमो तयार करा
Demo counter|डेमो काउंटर|डेमो काउंटर
Retailer · Shop owner|दुकानदार · दुकान मालिक|किरकोळ विक्रेता · दुकानमालक
Supplier · Sahyadri Wholesale|सप्लायर · सह्याद्री होलसेल|पुरवठादार · सह्याद्री होलसेल
Switch role|भूमिका बदलें|भूमिका बदला
Home|मुख्य पृष्ठ|मुख्य पान
Guide|अभ्यास|सराव
Personalize / replay tour|अपनी पसंद चुनें / परिचय फिर देखें|पसंती निवडा / ओळख पुन्हा पाहा
Share demo|डेमो साझा करें|डेमो शेअर करा
Retailer’s ledger|दुकान का बहीखाता|दुकानाची खातेवही
Wholesale desk|थोक बिक्री काउंटर|घाऊक विक्री काउंटर
Practice counter|अभ्यास काउंटर|सराव काउंटर
Counter assistant|काउंटर सहायक|काउंटर सहाय्यक
Try “Good Day four cartons”|कहें “गुड डे चार कार्टन”|म्हणा “गुड डे चार कार्टन”
Ask to open requests or read the list|माँग या सूची खोलने के लिए कहें|मागण्या किंवा यादी उघडायला सांगा
Microphone|माइक|माइक
Use text|लिखकर भेजें|लिहून पाठवा
Voice starts only when you tap Microphone.|बोलने के लिए माइक दबाएं।|बोलण्यासाठी माइक दाबा.
Your stock list|आपकी सामान सूची|तुमची मालाची यादी
Your list is empty. Speak a product and quantity, or choose a pack below.|सूची खाली है। सामान और मात्रा बोलें या पैक चुनें।|यादी रिकामी आहे. मालाचे नाव व प्रमाण सांगा किंवा पॅक निवडा.
Edit|बदलें|बदला
Remove|हटाएं|काढा
Review request|माँग जाँचें|मागणी तपासा
Undo last edit|पिछला बदलाव वापस लें|शेवटचा बदल मागे घ्या
Add a pack|पैक जोड़ें|पॅक जोडा
Catalogue pack|कैटलॉग का पैक|सूचीतील पॅक
Purchase units|कार्टन की संख्या|कार्टनची संख्या
Quantity|मात्रा|प्रमाण
Add to list|सूची में जोड़ें|यादीत जोडा
Your shop’s words|आपकी दुकान के शब्द|तुमच्या दुकानाचे शब्द
Forget|भूल जाएं|विसरा
Teach the counter a nickname for a pack you buy.|अपने पैक का स्थानीय नाम काउंटर को सिखाएं।|तुम्ही घेत असलेल्या पॅकचे टोपणनाव काउंटरला शिकवा.
Teach a nickname|अपना नाम सिखाएं|टोपणनाव शिकवा
What do you call it?|आप इसे क्या कहते हैं?|तुम्ही याला काय म्हणता?
Exact pack|सही पैक|नेमका पॅक
Review pairing|नाम और पैक जाँचें|नाव व पॅक तपासा
No published requests|कोई माँग जारी नहीं हुई|अजून मागणी पाठवलेली नाही
Switch to the retailer counter to publish a stock list in this demo.|डेमो में माँग भेजने के लिए दुकानदार का काउंटर खोलें।|या डेमोमध्ये मागणी पाठवण्यासाठी दुकानदाराचे काउंटर उघडा.
Review your order book and ask suppliers for prices.|ऑर्डर बुक जाँचें और सप्लायरों से भाव पूछें।|ऑर्डर वही तपासा आणि पुरवठादारांना दर विचारा.
Open order book|ऑर्डर बुक खोलें|ऑर्डर वही उघडा
Switch to retailer|दुकानदार बनें|दुकानदाराची भूमिका घ्या
Delivery by|डिलीवरी की समय सीमा|पोहोचण्याची अंतिम वेळ
Read request|माँग सुनें|मागणी ऐका
Change cut-off|समय सीमा बदलें|अंतिम वेळ बदला
Prepare quote|भाव तैयार करें|दरपत्रक तयार करा
Compare offers|भावों की तुलना|दरांची तुलना
Your quotes|आपके भाव|तुमची दरपत्रके
Full, on-time offers are ranked by delivered price. Late and partial offers follow.|समय पर पूरी मात्रा देने वाले भाव डिलीवरी सहित कीमत के क्रम में हैं। देर या कम मात्रा वाले भाव बाद में हैं।|वेळेत पूर्ण माल देणारे दर वाहतुकीसह किमतीनुसार आहेत. उशिराचे किंवा अपुऱ्या मालाचे दर त्यानंतर आहेत.
Review offer|भाव जाँचें|दर तपासा
Waiting for the first quote.|पहले भाव का इंतज़ार है।|पहिल्या दरपत्रकाची वाट पाहत आहे.
Load labelled sample quotes|नमूना भाव देखें|नमुना दरपत्रके पाहा
Confirmed orders|पक्की ऑर्डर|निश्चित ऑर्डर
Demo order|डेमो ऑर्डर|डेमो ऑर्डर
Accepted offers appear here with their agreed goods, total and delivery time.|स्वीकृत ऑर्डर का सामान, कुल रकम और डिलीवरी समय यहाँ दिखेंगे।|मान्य केलेल्या ऑर्डरचा माल, एकूण रक्कम आणि पोहोचण्याची वेळ येथे दिसेल.
Practice only|सिर्फ अभ्यास|फक्त सराव
Replay|फिर सुनें|पुन्हा ऐका
Unmute|आवाज़ चालू करें|आवाज सुरू करा
Mute|आवाज़ बंद करें|आवाज बंद करा
Skip practice|अभ्यास छोड़ें|सराव वगळा
Jump to step|अभ्यास का चरण चुनें|सरावाची पायरी निवडा
Speak your first line|पहला सामान बोलें|पहिला माल सांगा
Good Day, ten rupee pack, four cartons.|गुड डे, दस रुपये का पैक, चार कार्टन।|गुड डे, दहा रुपयांचा पॅक, चार कार्टन.
Try four cartons|चार कार्टन आज़माएं|चार कार्टन वापरून पाहा
Correct the quantity|मात्रा सुधारें|प्रमाण दुरुस्त करा
Actually three.|असल में तीन।|खरं तर तीन.
Change to three|तीन करें|तीन करा
Teach your shop’s word|दुकान का शब्द सिखाएं|दुकानाचा शब्द शिकवा
I call this laal packet.|मैं इसे लाल पैकेट कहता हूँ।|मी याला लाल पाकीट म्हणतो.
Pair nickname|नाम जोड़ें|टोपणनाव जोडा
Review the practice list|अभ्यास सूची जाँचें|सरावाची यादी तपासा
Good Day ₹10 · three cartons. Your nickname is laal packet.|गुड डे ₹10 · तीन कार्टन। आपका नाम लाल पैकेट है।|गुड डे ₹10 · तीन कार्टन. तुमचे टोपणनाव लाल पाकीट आहे.
Finish practice|अभ्यास पूरा करें|सराव पूर्ण करा
Hear a request|माँग सुनें|मागणी ऐका
The retailer needs three cartons before nine.|दुकानदार को नौ बजे से पहले तीन कार्टन चाहिए।|दुकानदाराला नऊच्या आधी तीन कार्टन हवे आहेत.
Open practice request|अभ्यास की माँग खोलें|सरावाची मागणी उघडा
Offer what you have|उपलब्ध मात्रा बताएं|उपलब्ध प्रमाण सांगा
Two cartons available. Total ₹3,300 including delivery.|दो कार्टन उपलब्ध हैं। डिलीवरी सहित कुल ₹3,300।|दोन कार्टन उपलब्ध. वाहतुकीसह एकूण ₹3,300.
Show partial coverage|आंशिक आपूर्ति देखें|अंशतः पुरवठा पाहा
Review the shortfall|कमी जाँचें|कमतरता तपासा
Two of three cartons offered. One carton remains uncovered.|तीन में से दो कार्टन मिलेंगे। एक कार्टन कम है।|तीनपैकी दोन कार्टन मिळतील. एक कार्टन कमी आहे.
Close|बंद करें|बंद करा
Confirm shop nickname|दुकान का नाम पक्का करें|दुकानाचे टोपणनाव निश्चित करा
When you say|जब आप कहें|तुम्ही म्हटल्यावर
, use|, यह पैक चुनें|, हा पॅक निवडा
This replaces the previous pairing.|यह पहले का नाम और पैक संबंध बदलेगा।|आधीची नाव-पॅक जोडी बदलेल.
Save nickname|नाम सहेजें|टोपणनाव जतन करा
Shop nickname saved.|नाम सहेजा गया।|टोपणनाव जतन केले.
Pair another device|दूसरा उपकरण जोड़ें|दुसरे उपकरण जोडा
Open this single-use link on your other device within five minutes to access this demo as a retailer.|दुकानदार का डेमो खोलने के लिए पाँच मिनट में यह एकबारगी लिंक दूसरे उपकरण पर खोलें।|दुकानदाराचा डेमो उघडण्यासाठी पाच मिनिटांत ही एकदाच वापरता येणारी लिंक दुसऱ्या उपकरणावर उघडा.
Private pairing link|उपकरण जोड़ने का निजी लिंक|उपकरण जोडण्यासाठी खासगी लिंक
Copy link|लिंक कॉपी करें|लिंक कॉपी करा
Edit quantity|मात्रा बदलें|प्रमाण बदला
Cartons|कार्टन|कार्टन
Save quantity|मात्रा सहेजें|प्रमाण जतन करा
No reversible edits in this session.|इस सत्र में वापस लेने योग्य बदलाव नहीं है।|या सत्रात मागे घेण्यासारखा बदल नाही.
Last draft edit undone.|पिछला बदलाव वापस लिया गया।|शेवटचा बदल मागे घेतला.
Nickname removed.|नाम हटाया गया।|टोपणनाव काढले.
Add a product and quantity first.|पहले सामान और मात्रा जोड़ें।|आधी माल आणि प्रमाण जोडा.
Service area · local demo market|सेवा क्षेत्र · स्थानीय डेमो बाज़ार|सेवा क्षेत्र · स्थानिक डेमो बाजार
Tomorrow’s delivery cut-off (IST)|कल डिलीवरी की अंतिम समय सीमा (भारतीय समय)|उद्या माल पोहोचण्याची अंतिम वेळ (भारतीय वेळ)
Ask suppliers for prices|सप्लायरों से भाव पूछें|पुरवठादारांना दर विचारा
Your request is open to demo suppliers.|आपकी माँग डेमो सप्लायरों को भेज दी गई है।|तुमची मागणी डेमो पुरवठादारांसाठी खुली आहे.
Sample offers loaded.|नमूना भाव दिखाए गए।|नमुना दरपत्रके दाखवली.
Change delivery cut-off|डिलीवरी की समय सीमा बदलें|पोहोचण्याची अंतिम वेळ बदला
Tomorrow, IST|कल, भारतीय समय|उद्या, भारतीय वेळ
Update comparison|तुलना बदलें|तुलना अद्ययावत करा
Offers ranked against your new deadline.|भाव आपकी नई समय सीमा के अनुसार लगाए गए हैं।|नव्या अंतिम वेळेनुसार दरांची क्रमवारी लावली.
Confirm demo order|डेमो ऑर्डर पक्की करें|डेमो ऑर्डर निश्चित करा
Delivered basket total|डिलीवरी सहित कुल रकम|वाहतुकीसह एकूण रक्कम
Accept this demo offer|यह डेमो भाव स्वीकारें|हे डेमो दरपत्रक स्वीकारा
Demo order confirmed.|डेमो ऑर्डर पक्की हुई।|डेमो ऑर्डर निश्चित झाली.
Prepare your quote|अपना भाव तैयार करें|तुमचे दरपत्रक तयार करा
Available cartons|उपलब्ध कार्टन|उपलब्ध कार्टन
Basket total including delivery (₹)|डिलीवरी सहित कुल रकम (₹)|वाहतुकीसह एकूण रक्कम (₹)
Arrival tomorrow, IST|कल पहुँचने का समय, भारतीय समय|उद्या पोहोचण्याची वेळ, भारतीय वेळ
Valid for (hours)|वैध अवधि (घंटे)|वैधता (तास)
Review quote|भाव जाँचें|दरपत्रक तपासा
Publish this quote?|यह भाव भेजें?|हे दरपत्रक पाठवायचे?
Publish demo quote|डेमो भाव भेजें|डेमो दरपत्रक पाठवा
Your quote has been published.|आपका भाव भेजा गया।|तुमचे दरपत्रक पाठवले.
Your stock list has been updated.|सामान की सूची बदल दी गई।|मालाची यादी अद्ययावत केली.
There is no open request to quote yet.|अभी भाव देने के लिए कोई खुली माँग नहीं है।|दर देण्यासाठी सध्या खुली मागणी नाही.
Listening… Tap Microphone to stop.|सुन रहे हैं… रोकने के लिए माइक दबाएं।|ऐकत आहे… थांबवण्यासाठी माइक दाबा.
Listening stopped.|सुनना बंद हुआ।|ऐकणे थांबले.
This browser has no speech recognition. Type the same instruction below.|इस ब्राउज़र में आवाज़ पहचान उपलब्ध नहीं है। नीचे अपना निर्देश लिखें।|या ब्राउझरमध्ये आवाज ओळखण्याची सुविधा नाही. खाली सूचना लिहा.
Workspace refreshed.|काउंटर अपडेट हो गया।|काउंटर अद्ययावत केले.
Connection unavailable. Your last saved list is shown.|कनेक्शन उपलब्ध नहीं है। पिछली सहेजी सूची दिखाई गई है।|जोडणी उपलब्ध नाही. शेवटची जतन केलेली यादी दाखवली आहे.
Open the retailer demo to pair a device.|उपकरण जोड़ने के लिए दुकानदार डेमो खोलें।|उपकरण जोडण्यासाठी दुकानदाराचा डेमो उघडा.
Practice finished. Your counter is ready.|अभ्यास पूरा हुआ। आपका काउंटर तैयार है।|सराव पूर्ण. तुमचे काउंटर तयार आहे.
Paused. Your saved list is ready.|रोक दिया गया। आपकी सहेजी सूची तैयार है।|थांबवले. जतन केलेली यादी तयार आहे.
Enter a command or choose a catalogue pack.|निर्देश लिखें या सूची से पैक चुनें।|सूचना लिहा किंवा सूचीतील पॅक निवडा.
No previous order here. Please name the product and pack.|यहाँ कोई पिछली ऑर्डर नहीं है। सामान और पैक बताएं।|आधीची ऑर्डर नाही. माल आणि पॅक सांगा.
Which biscuit and pack? Choose the exact item from the catalogue.|कौन से बिस्कुट और पैक? सूची से सही पैक चुनें।|कोणते बिस्कीट व पॅक? सूचीतील नेमका पॅक निवडा.
Review last order|पिछली ऑर्डर जाँचें|मागील ऑर्डर तपासा
Use these quantities in draft|ये मात्राएं सूची में लें|हे प्रमाण यादीत घ्या
Your draft is empty.|आपकी सूची खाली है।|तुमची यादी रिकामी आहे.
Choose a catalogue item and a whole quantity up to 9999.|सूची से पैक चुनें और 9999 तक की पूरी संख्या भरें।|सूचीतील पॅक निवडा आणि 9999 पर्यंत पूर्ण संख्या भरा.
Enter a valid nickname.|सही स्थानीय नाम भरें।|योग्य टोपणनाव लिहा.
Review the draft and delivery deadline. Close the current request first.|सूची और डिलीवरी की समय सीमा जाँचें। पहले खुली माँग पूरी करें।|यादी व अंतिम वेळ तपासा. आधी सध्याची मागणी पूर्ण करा.
Choose a valid deadline for an open request.|खुली माँग के लिए सही समय सीमा चुनें।|खुल्या मागणीसाठी योग्य अंतिम वेळ निवडा.
Enter available cartons for each requested item.|हर सामान के लिए उपलब्ध कार्टन भरें।|प्रत्येक वस्तूसाठी उपलब्ध कार्टनची संख्या भरा.
Check delivered total, arrival and expiry.|डिलीवरी सहित रकम, पहुँचने का समय और वैधता जाँचें।|वाहतुकीसह रक्कम, आगमनाची वेळ व वैधता तपासा.
This offer is closed, expired or revised. Review current quotes.|यह भाव बंद, समाप्त या बदला गया है। मौजूदा भाव जाँचें।|हे दरपत्रक बंद झाले, बदलले किंवा त्याची मुदत संपली. सध्याचे दर तपासा.
Workspace changed. Refresh and review before trying again.|काउंटर पर बदलाव हुआ है। दोबारा कोशिश से पहले नई जानकारी जाँचें।|काउंटरवर बदल झाला आहे. पुन्हा प्रयत्न करण्याआधी नवी माहिती तपासा.
This invitation has expired or was already used.|यह लिंक समाप्त हो चुका है या पहले इस्तेमाल हुआ है।|या लिंकची मुदत संपली आहे किंवा ती आधीच वापरली आहे.
Could not save this change.|यह बदलाव सहेजा नहीं जा सका।|हा बदल जतन करता आला नाही.
Workspace|कार्यस्थल|कामाचे ठिकाण
open|खुली|खुली
closed|बंद|बंद
`
  .trim()
  .split("\n");
const translations = new Map(
  rows.map((row) => {
    const [source, hi, mr] = row.trim().split("|");
    return [source, { hi, mr }];
  }),
);
const patterns = [
  [/^(\d+) lines$/, "$1 पंक्तियाँ", "$1 नोंदी"],
  [/^(\d+) × carton$/, "$1 × कार्टन", "$1 × कार्टन"],
  [
    /^(\d+\. )(.+)$/,
    (m, n, t) => n + translate(t, "hi"),
    (m, n, t) => n + translate(t, "mr"),
  ],
  [/^Request (RFQ-.+)$/, "माँग $1", "मागणी $1"],
  [/^(.*) · sample$/, "$1 · नमूना", "$1 · नमुना"],
  [
    /^(Full · on time|Full · after cut-off|Partial coverage|Expired) · (.+) · revision (\d+)$/,
    (m, x, t, r) => offerStatus[x][0] + " · " + t + " · संस्करण " + r,
    (m, x, t, r) => offerStatus[x][1] + " · " + t + " · आवृत्ती " + r,
  ],
  [/^(.+): (\d+) of (\d+)$/, "$1: $3 में से $2", "$1: $3 पैकी $2"],
  [/^Saved (.+)\.$/, "$1 सहेजा गया।", "$1 जतन केले."],
  [/^Promised arrival (.+)$/, "पहुँचने का तय समय $1", "पोहोचण्याची ठरलेली वेळ $1"],
  [
    /^Arrival (.+) IST$/,
    "पहुँचने का समय $1 (भारतीय समय)",
    "पोहोचण्याची वेळ $1 (भारतीय वेळ)",
  ],
  [/^· revision (\d+)$/, "· संस्करण $1", "· आवृत्ती $1"],
  [
    /^(.+) including delivery · (.+) IST$/,
    "$1 डिलीवरी सहित · $2 (भारतीय समय)",
    "$1 वाहतुकीसह · $2 (भारतीय वेळ)",
  ],
  [/^(.*) · (\d+) requested$/, "$1 · माँग $2", "$1 · मागणी $2"],
  [/^Heard: (.+)$/, "सुना: $1", "ऐकले: $1"],
  [/^Listening: (.+)$/, "सुन रहे हैं: $1", "ऐकत आहे: $1"],
  [
    /^Microphone: (.+)\. You can type below\.$/,
    "माइक: $1। नीचे लिखें।",
    "माइक: $1. खाली लिहा.",
  ],
  [
    /^Please choose the exact pack and quantity for “(.+)”. Other recognised items are saved\.$/,
    "“$1” के लिए सही पैक और मात्रा चुनें। पहचाना गया बाकी सामान सहेज लिया है।",
    "“$1” साठी नेमका पॅक व प्रमाण निवडा. ओळखलेला इतर माल जतन केला आहे.",
  ],
];
const offerStatus = {
  "Full · on time": ["पूरी मात्रा · समय पर", "पूर्ण माल · वेळेत"],
  "Full · after cut-off": ["पूरी मात्रा · देर से", "पूर्ण माल · उशिरा"],
  "Partial coverage": ["आंशिक आपूर्ति", "अंशतः पुरवठा"],
  Expired: ["समय समाप्त", "मुदत संपली"],
};
export function translate(text, lang) {
  if (!["hi", "mr"].includes(lang) || typeof text !== "string") return text;
  const source = text.trim(),
    direct = translations.get(source)?.[lang];
  if (direct) return text.replace(source, () => direct);
  for (const [pattern, hi, mr] of patterns)
    if (pattern.test(source))
      return text.replace(source, () =>
        source.replace(pattern, lang === "hi" ? hi : mr),
      );
  return text;
}
export function localize(root, lang) {
  if (!root || lang === "en") return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const n = walker.currentNode;
    if (!n.parentElement.closest('[translate="no"]'))
      n.nodeValue = translate(n.nodeValue, lang);
  }
  for (const el of root.querySelectorAll("[placeholder], [aria-label]"))
    for (const prop of ["placeholder", "aria-label"])
      if (el.hasAttribute(prop))
        el.setAttribute(prop, translate(el.getAttribute(prop), lang));
}

"""Seed 6 municipal departments (per AGENTS.md) and 48 multilingual/code-mixed complaints."""

from __future__ import annotations

from typing import Any

DEPARTMENTS: list[dict[str, Any]] = [
    {
        "id": "water_supply",
        "name": "Water Supply",
        "short_name": "Water Supply",
        "description": "Drinking water contamination, burst water mains, low tap pressure, and irregular supply.",
        "color": "#0ea5e9",
        "prototypes": [
            "Drinking water tap supply is muddy, yellow, contaminated, or foul smelling in our homes",
            "Main underground drinking water pipeline burst flooding the street and wasting clean water",
            "No tap water supply in residential houses for three days and water tanker has not arrived",
            "नल से गंदा बदबूदार पानी आ रहा है, पानी की पाइपलाइन फट गई है और पानी नहीं आ रहा",
            "குடிநீர் குழாய் உடைந்து தண்ணீர் வீணாகிறது, குழாயில் சேறு கலந்த அசுத்த நீர் வருகிறது",
            "കുടിവെള്ള പൈപ്പ് പൊട്ടി വെള്ളം പാഴാകുന്നു, പൈപ്പിൽ നിന്ന് മലിനമായ വെള്ളം വരുന്നു",
        ],
    },
    {
        "id": "roads_potholes",
        "name": "Roads & Potholes",
        "short_name": "Roads & Potholes",
        "description": "Deep potholes, cratered asphalt roads, damaged footpaths, and road accident hazards.",
        "color": "#f97316",
        "prototypes": [
            "Huge dangerous potholes, deep pits, and holes in the road or street in front of houses",
            "Broken tarmac, damaged asphalt road, cracked street pavement, and broken footpath",
            "Many potholes and uneven craters on the road surface causing two-wheeler and car accidents",
            "घर के सामने सड़क पर बहुत गड्ढे हैं, रोड टूट गई है और डामर उखड़ गया है",
            "വീടിനു മുന്നിലെ റോഡിലും വഴിയിലും ഒരുപാട് കുഴികളുണ്ട്, ടാർ പൊളിഞ്ഞ് റോഡ് തകർന്നിരിക്കുന്നു",
            "வீட்டின் முன்பு சாலையில் பெரிய குழிகள் உள்ளன, தார் சாலை உடைந்துள்ளது; घरासमोर रस्त्यावर मोठे खड्डे पडले आहेत",
        ],
    },
    {
        "id": "streetlights_electricity",
        "name": "Streetlights & Electricity",
        "short_name": "Lights & Power",
        "description": "Non-working streetlights, sparking transformers, hanging live wires, and power outages.",
        "color": "#eab308",
        "prototypes": [
            "Streetlights along the main road are non-functional leaving the entire stretch pitch dark at night",
            "Electric transformer sparking loudly with low hanging live electric cables posing electrocution risk",
            "Frequent unscheduled electricity blackouts and voltage fluctuation damaging appliances",
            "स्ट्रीट लाइट बंद होने से अंधेरा है, बिजली कटौती और ट्रांसफार्मर से चिंगारी निकल रही है",
            "தெருவிளக்குகள் எரியவில்லை, மின்சாரம் துண்டிப்பு மற்றும் டிரான்ஸ்பார்மர் தீப்பொறி புகார்",
            "തെരുവുവിളക്കുകൾ കത്തുന്നില്ല, വൈദ്യുതി മുടക്കവും ട്രാൻസ്ഫോർമർ തീപ്പൊരിയും അപകടമുണ്ടാക്കുന്നു",
        ],
    },
    {
        "id": "waste_sanitation",
        "name": "Waste & Sanitation",
        "short_name": "Waste & Sanitation",
        "description": "Uncollected garbage dumps, overflowing bins, dead animals, and public toilet hygiene.",
        "color": "#10b981",
        "prototypes": [
            "Overflowing municipal garbage bins and rotting waste piles uncollected for days causing unbearable stench",
            "Door-to-door garbage collection van has not visited our colony and trash is piling up",
            "Public toilet block filthy and choked with zero sanitation cleaning staff",
            "कचरा गाड़ी कई दिन से नहीं आई, कूड़े के ढेर से भारी बदबू और गंदगी फैल रही है",
            "குப்பைத் தொட்டிகள் நிரம்பி வழிந்து துர்நாற்றம் வீசுகிறது, குப்பை வண்டி வரவில்லை",
            "മാലിന്യത്തൊട്ടികൾ നിറഞ്ഞ് കവിയുന്നു, ചവറ് എടുക്കാത്തതിനാൽ കടുത്ത ദുർഗന്ധം പരക്കുന്നു",
        ],
    },
    {
        "id": "drainage_flooding",
        "name": "Drainage & Flooding",
        "short_name": "Drainage & Floods",
        "description": "Blocked stormwater drains, sewage backflow, waterlogged streets, and monsoon flooding.",
        "color": "#6366f1",
        "prototypes": [
            "Blocked stormwater drain and clogged sewer pipe overflowing dirty sewage wastewater",
            "Heavy knee-deep rainwater logging and monsoon flooding across residential colony",
            "Choked gutter and overflowing drainage canal with standing rainwater and stagnant sewage",
            "नाली और सीवर जाम होने से गंदा पानी भर गया है और बारिश का जलभराव हो गया है",
            "கழிவுநீர் சாக்கடை அடைத்து மழைநீர் தேங்கி வெள்ளம் போல் ஓடுகிறது",
            "ഓടയും അഴുക്കുചാലും അടഞ്ഞ് വീടിനു മുന്നിലും വഴിയിലും മലിനജലവും മഴവെള്ളവും കെട്ടിക്കിടക്കുന്നു",
        ],
    },
    {
        "id": "public_safety_parks",
        "name": "Public Safety & Parks",
        "short_name": "Safety & Parks",
        "description": "Broken park equipment, missing park gates/fencing, aggressive stray dogs, and unsafe open spaces.",
        "color": "#ec4899",
        "prototypes": [
            "Broken swings, damaged playground slides, and collapsed boundary fence in municipal children park",
            "Aggressive stray dog pack attacking morning walkers and schoolchildren inside colony park",
            "Overgrown thorny bushes, broken benches, and no security guard at public park entrance",
            "बच्चों के पार्क में झूले टूटे हैं, गेट टूटा है और आवारा कुत्तों का आतंक है",
            "பூங்காவில் ஊஞ்சல் உடைந்துள்ளது, வேலி இல்லை மற்றும் தெருநாய் தொல்லை அதிகமாக உள்ளது",
            "പാർക്കിലെ ഊഞ്ഞാലുകൾ തകർന്നു, ഗേറ്റ് തകർന്നു, തെരുവുനായ ആക്രമണം രൂക്ഷമാണ്",
        ],
    },
]


# 48 realistic complaints spanning EN, HI, ML, TA, MR, and code-mixed text across all 4 priority tiers
SEED_COMPLAINTS: list[dict[str, Any]] = [
    # --- Cluster A: Gandhi Market Potholes (8 reports -> Critical [8+]) ---
    {
        "citizen_name": "Arjun Mehta",
        "language": "en",
        "ward": "Ward 12",
        "channel": "web",
        "text": "Deep dangerous potholes near Gandhi Market junction are causing two-wheeler accidents every morning.",
    },
    {
        "citizen_name": "सविता वर्मा",
        "language": "hi",
        "ward": "Ward 12",
        "channel": "whatsapp",
        "text": "गांधी मार्केट चौराहे के पास सड़क पर बहुत बड़े और गहरे गड्ढे हो गए हैं, रोज़ गाड़ियां गिर रही हैं।",
    },
    {
        "citizen_name": "रोहित देशमुख",
        "language": "mr",
        "ward": "Ward 12",
        "channel": "mobile",
        "text": "गांधी मार्केट चौकाजवळ रस्त्यावर मोठमोठे खड्डे पडले आहेत, दुचाकी घसरून अपघात होत आहेत.",
    },
    {
        "citizen_name": "கார்த்திக் ராஜன்",
        "language": "ta",
        "ward": "Ward 12",
        "channel": "web",
        "text": "காந்தி மார்க்கெட் சந்திப்பு அருகே சாலையில் பெரிய குழிகள் உள்ளன, தினமும் இருசக்கர வாகன விபத்து நடக்கிறது.",
    },
    {
        "citizen_name": "അനിൽ കുമാർ",
        "language": "ml",
        "ward": "Ward 12",
        "channel": "mobile",
        "text": "ഗാന്ധി മാർക്കറ്റ് ജംഗ്ഷന് സമീപം റോഡിൽ വലിയ കുഴികൾ രൂപപ്പെട്ടിട്ടുണ്ട്, ഇരുചക്രവാഹന അപകടങ്ങൾ പതിവാണ്.",
    },
    {
        "citizen_name": "Karan Malhotra",
        "language": "code-mixed",
        "ward": "Ward 12",
        "channel": "whatsapp",
        "text": "Gandhi Market chowk pe road mein bahut bade potholes hain, daily bike slip ho rahi hai.",
    },
    {
        "citizen_name": "Suresh Babu",
        "language": "code-mixed",
        "ward": "Ward 12",
        "channel": "mobile",
        "text": "Gandhi Market junction road la periya kuzhi irukku, two wheeler accident aagiduchu.",
    },
    {
        "citizen_name": "Nikhil Varghese",
        "language": "code-mixed",
        "ward": "Ward 12",
        "channel": "web",
        "text": "Gandhi Market road il valiya kuzhi aanu, scooter riders daily veezhum avastha aanu.",
    },

    # --- Cluster B: Contaminated Tap Water in Sector 4 (6 reports -> High [5-7]) ---
    {
        "citizen_name": "Priya Nair",
        "language": "en",
        "ward": "Ward 4",
        "channel": "web",
        "text": "Tap drinking water in Sector 4 homes is muddy, yellow, and foul smelling since Tuesday morning.",
    },
    {
        "citizen_name": "राकेश गुप्ता",
        "language": "hi",
        "ward": "Ward 4",
        "channel": "helpline",
        "text": "सेक्टर 4 के घरों में नल से गंदा, पीला और बदबूदार पीने का पानी आ रहा है।",
    },
    {
        "citizen_name": "मीरा नायर",
        "language": "ml",
        "ward": "Ward 4",
        "channel": "web",
        "text": "സെക്ടർ 4 വീടുകളിലെ പൈപ്പിൽ നിന്നും ചെളിയും ദുർഗന്ധവുമുള്ള മലിനജലമാണ് ചൊവ്വാഴ്ച മുതൽ വരുന്നത്.",
    },
    {
        "citizen_name": "प्रिया कुलकर्णी",
        "language": "mr",
        "ward": "Ward 4",
        "channel": "whatsapp",
        "text": "सेक्टर 4 मधील घरांमध्ये नळाला गढूळ, पिवळे आणि दुर्गंधीयुक्त पिण्याचे पाणी येत आहे.",
    },
    {
        "citizen_name": "செல்வி முருகன்",
        "language": "ta",
        "ward": "Ward 4",
        "channel": "mobile",
        "text": "செக்டர் 4 வீடுகளில் குழாயில் இருந்து சேறு கலந்த துர்நாற்றம் வீசும் குடிநீர் வருகிறது.",
    },
    {
        "citizen_name": "Ritu Chauhan",
        "language": "code-mixed",
        "ward": "Ward 4",
        "channel": "whatsapp",
        "text": "Sector 4 mein tap se bilkul dirty yellow paani aa raha hai, peene layak nahi hai.",
    },

    # --- Cluster C: Burst Water Pipeline near Central Park Gate (5 reports -> High [5-7]) ---
    {
        "citizen_name": "Siddharth Kapoor",
        "language": "en",
        "ward": "Ward 6",
        "channel": "mobile",
        "text": "Underground drinking water pipeline burst near Central Park gate wasting clean water onto the street.",
    },
    {
        "citizen_name": "संजय यादव",
        "language": "hi",
        "ward": "Ward 6",
        "channel": "whatsapp",
        "text": "सेंट्रल पार्क गेट के पास पानी की मुख्य पाइपलाइन फट गई है और सड़क पर सारा पीने का पानी बह रहा है।",
    },
    {
        "citizen_name": "விஜய் ஆனந்த்",
        "language": "ta",
        "ward": "Ward 6",
        "channel": "web",
        "text": "சென்ட்ரல் பார்க் கேட் அருகே குடிநீர் குழாய் உடைந்து சுத்தமான தண்ணீர் சாலையில் வீணாக ஓடுகிறது.",
    },
    {
        "citizen_name": "മനോജ് പിള്ള",
        "language": "ml",
        "ward": "Ward 6",
        "channel": "mobile",
        "text": "സെൻട്രൽ പാർക്ക് ഗേറ്റിന് സമീപം കുടിവെള്ള പൈപ്പ് പൊട്ടി ശുദ്ധജലം റോഡിലൂടെ പാഴായി ഒഴുകുന്നു.",
    },
    {
        "citizen_name": "अजय मोरे",
        "language": "mr",
        "ward": "Ward 6",
        "channel": "helpline",
        "text": "सेंट्रल पार्क गेटजवळ पिण्याच्या पाण्याची मुख्य पाईपलाईन फुटून शुद्ध पाणी रस्त्यावर वाया जात आहे.",
    },

    # --- Cluster D: Uncollected Garbage at Nehru Nagar (4 reports -> Medium [3-4]) ---
    {
        "citizen_name": "Neha Sharma",
        "language": "en",
        "ward": "Ward 9",
        "channel": "mobile",
        "text": "Garbage bins at Nehru Nagar have not been cleared for five days, causing unbearable stench.",
    },
    {
        "citizen_name": "कविता जोशी",
        "language": "hi",
        "ward": "Ward 9",
        "channel": "whatsapp",
        "text": "नेहरू नगर में पांच दिनों से कचरा गाड़ी नहीं आई है, कूड़े के ढेर से भारी बदबू फैल रही है।",
    },
    {
        "citizen_name": "സുരേഷ് ബാബു",
        "language": "ml",
        "ward": "Ward 9",
        "channel": "web",
        "text": "നെഹ്റു നഗറിലെ മാലിന്യത്തൊട്ടികൾ അഞ്ചു ദിവസമായി വൃത്തിയാക്കിയിട്ടില്ല, കടുത്ത ദുർഗന്ധം പരക്കുന്നു.",
    },
    {
        "citizen_name": "अनिता चव्हाण",
        "language": "mr",
        "ward": "Ward 9",
        "channel": "mobile",
        "text": "नेहरू नगरमधील कचराकुंड्या पाच दिवसांपासून साफ केलेल्या नाहीत, परिसरात दुर्गंधी पसरली आहे.",
    },

    # --- Cluster E: Sparking Transformer & Live Wires at Station Road (4 reports -> Medium [3-4]) ---
    {
        "citizen_name": "Vikram Rao",
        "language": "en",
        "ward": "Ward 7",
        "channel": "web",
        "text": "Electric transformer near Station Road is sparking loudly with live wires hanging dangerously low.",
    },
    {
        "citizen_name": "अमित तिवारी",
        "language": "hi",
        "ward": "Ward 7",
        "channel": "mobile",
        "text": "स्टेशन रोड के पास बिजली के ट्रांसफार्मर से तेज़ चिंगारियां निकल रही हैं और तार नीचे लटक रहे हैं।",
    },
    {
        "citizen_name": "संदीप पाटील",
        "language": "mr",
        "ward": "Ward 7",
        "channel": "helpline",
        "text": "स्टेशन रोडजवळ विजेच्या ट्रान्सफॉर्मरमधून ठिणग्या उडत आहेत आणि जिवंत तारा खाली लोंबकळत आहेत.",
    },
    {
        "citizen_name": "ரமேஷ் பாபு",
        "language": "ta",
        "ward": "Ward 7",
        "channel": "web",
        "text": "ஸ்டேஷன் ரோடு அருகே மின் டிரான்ஸ்பார்மரில் இருந்து தீப்பொறி வருகிறது, மின் கம்பிகள் தாழ்வாக தொங்குகின்றன.",
    },

    # --- Cluster F: Dark Streetlights along MG Road (4 reports -> Medium [3-4]) ---
    {
        "citizen_name": "Rohan Iyer",
        "language": "en",
        "ward": "Ward 3",
        "channel": "web",
        "text": "All streetlights along MG Road stretch have been off for a week, making night travel unsafe.",
    },
    {
        "citizen_name": "दीपक मिश्रा",
        "language": "hi",
        "ward": "Ward 3",
        "channel": "web",
        "text": "एमजी रोड पर एक हफ्ते से सारी स्ट्रीट लाइट बंद हैं, रात में अंधेरे के कारण चलना असुरक्षित है।",
    },
    {
        "citizen_name": "ലക്ഷ്മി മേനോൻ",
        "language": "ml",
        "ward": "Ward 3",
        "channel": "mobile",
        "text": "എംജി റോഡിലെ തെരുവുവിളക്കുകൾ ഒരാഴ്ചയായി കത്തുന്നില്ല, രാത്രിയിൽ യാത്ര ചെയ്യുന്നത് സുരക്ഷിതമല്ല.",
    },
    {
        "citizen_name": "பிரியா சுந்தர்",
        "language": "ta",
        "ward": "Ward 3",
        "channel": "whatsapp",
        "text": "எம்ஜி சாலையில் ஒரு வாரமாக தெருவிளக்குகள் எரியவில்லை, இரவில் நடமாட பாதுகாப்பற்றதாக உள்ளது.",
    },

    # --- Cluster G: Clogged Drainage & Street Flooding in Ward 5 (4 reports -> Medium [3-4]) ---
    {
        "citizen_name": "Lakshmi Narayanan",
        "language": "en",
        "ward": "Ward 5",
        "channel": "web",
        "text": "Blocked stormwater drain in Ward 5 is overflowing sewage and flooding the residential lanes.",
    },
    {
        "citizen_name": "Harishankar Pillai",
        "language": "ml",
        "ward": "Ward 5",
        "channel": "mobile",
        "text": "വാർഡ് 5 ലെ പ്രധാന ഓടയും അഴുക്കുചാലും അടഞ്ഞ് മലിനജലവും വെള്ളവും റോഡിൽ കെട്ടിക്കിടക്കുന്നു.",
    },
    {
        "citizen_name": "कमलेश वर्मा",
        "language": "hi",
        "ward": "Ward 5",
        "channel": "whatsapp",
        "text": "वार्ड 5 में नाली जाम होने से गंदा सीवर पानी सड़क पर भर गया है और जलभराव हो गया है।",
    },
    {
        "citizen_name": "அருள் குமார்",
        "language": "ta",
        "ward": "Ward 5",
        "channel": "web",
        "text": "வார்டு 5 தெருவில் கழிவுநீர் சாக்கடை அடைத்து மழைநீரும் கழிவுநீரும் சாலையில் வெள்ளம் போல் தேங்கியுள்ளது.",
    },

    # --- Cluster H: Broken Park Swings & Open Gate at Rose Garden (3 reports -> Medium [3-4]) ---
    {
        "citizen_name": "Ananya Das",
        "language": "en",
        "ward": "Ward 10",
        "channel": "web",
        "text": "Broken swings, rusted slides, and collapsed boundary fence in Rose Garden children park pose safety risks.",
    },
    {
        "citizen_name": "पूजा सिंह",
        "language": "hi",
        "ward": "Ward 10",
        "channel": "mobile",
        "text": "रोज़ गार्डन बच्चों के पार्क में झूले और बाउंड्री गेट टूटे पड़े हैं, बच्चों की सुरक्षा को खतरा है।",
    },
    {
        "citizen_name": "स्नेहल जाधव",
        "language": "mr",
        "ward": "Ward 10",
        "channel": "web",
        "text": "रोझ गार्डन बाल उद्यानातील झोके तुटलेले असून कंपाऊंडची भिंत आणि गेट कोसळल्याने धोका आहे.",
    },

    # --- Cluster I: Waterlogging & Flooded Underpass at Lake View (3 reports -> Medium [3-4]) ---
    {
        "citizen_name": "Farhan Siddiqui",
        "language": "en",
        "ward": "Ward 15",
        "channel": "web",
        "text": "Heavy knee-deep waterlogging at Lake View underpass due to choked stormwater drainage pipes.",
    },
    {
        "citizen_name": "मनोज कुमार",
        "language": "hi",
        "ward": "Ward 15",
        "channel": "helpline",
        "text": "लेक व्यू अंडरपास में नाले बंद होने से घुटनों तक जलभराव और बाढ़ जैसी स्थिति बन गई है।",
    },
    {
        "citizen_name": "രാഹുൽ വർമ്മ",
        "language": "ml",
        "ward": "Ward 15",
        "channel": "web",
        "text": "ലേക്ക് വ്യൂ അണ്ടർപാസിൽ ഓട അടഞ്ഞതിനാൽ മുട്ടോളം വെള്ളക്കെട്ടും വെള്ളപ്പൊക്കവും രൂപപ്പെട്ടിട്ടുണ്ട്.",
    },

    # --- Cluster J: Stray Dog Menace at Ward 16 Park (2 reports -> Low [1-2]) ---
    {
        "citizen_name": "ആതിര രാജേഷ്",
        "language": "ml",
        "ward": "Ward 16",
        "channel": "mobile",
        "text": "വാർഡ് 16 ലെ പാർക്കിൽ തെരുവുനായ്ക്കളുടെ ശല്യം കാരണം പ്രഭാതസവാരിക്കാർക്കും കുട്ടികൾക്കും ഇറങ്ങാൻ കഴിയുന്നില്ല.",
    },
    {
        "citizen_name": "Deepa Krishnan",
        "language": "en",
        "ward": "Ward 16",
        "channel": "web",
        "text": "Aggressive stray dog pack inside Ward 16 municipal park is chasing morning walkers and kids.",
    },

    # --- Unique Standalone Issues (5 reports -> Low [1-2]) ---
    {
        "citizen_name": "Kavya Menon",
        "language": "en",
        "ward": "Ward 2",
        "channel": "web",
        "text": "Zero drinking water supply in Green Park upper floor flats for the past three days.",
    },
    {
        "citizen_name": "तुषार भोसले",
        "language": "mr",
        "ward": "Ward 1",
        "channel": "web",
        "text": "शिवाजी चौकातील मुख्य फुटपाथ खचलेला असून रस्त्याच्या कडेला मोठा खड्डा पडला आहे.",
    },
    {
        "citizen_name": "सुनीता अग्रवाल",
        "language": "hi",
        "ward": "Ward 14",
        "channel": "helpline",
        "text": "वार्ड 14 के सार्वजनिक शौचालय में सफाई नहीं होने से भारी बदबू और कचरा जमा है।",
    },
    {
        "citizen_name": "மணிகண்டன் வேலு",
        "language": "ta",
        "ward": "Ward 13",
        "channel": "mobile",
        "text": "அண்ணா நகர் மெயின் ரோட்டில் ஆறு மணி நேரத்திற்கும் மேலாக மின்சாரம் துண்டிக்கப்பட்டுள்ளது.",
    },
    {
        "citizen_name": "Sameer Kulkarni",
        "language": "code-mixed",
        "ward": "Ward 8",
        "channel": "whatsapp",
        "text": "Shivaji Park ke paas benches toote hain aur security guard nahi hai evening mein.",
    },
]

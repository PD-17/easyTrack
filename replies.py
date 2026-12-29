"""What the app says back, in the user's language. ai.speak turns it into sound."""
import re

import ai

PARTS = ("heard", "kcal", "ask_price", "day", "ask_amount", "total", "price", "ask_save", "unclear", "not_saved",
         "day_kcal", "day_spent")
REPLIES = {language: dict(zip(PARTS, texts, strict=True)) for language, texts in {
    "en-IN": ("I heard: {text}.", "That's about {kcal} calories.", "How much did it cost?",
              "Saved. Today you've had {kcal} calories and spent {spent} rupees.", "How much {name} did you have?",
              "That's {kcal} calories and {price} rupees.", "{price} rupees.", "Shall I save it?",
              "I didn't get that.", "Okay, I haven't saved it. What should I change?",
              "Saved. That's {kcal} calories today.", "Saved. You've spent {spent} rupees today."),
    "hi-IN": ("मैंने सुना: {text}।", "लगभग {kcal} कैलोरी।", "कितने पैसे लगे?",
              "सेव हो गया। आज कुल {kcal} कैलोरी और {spent} रुपये खर्च हुए।", "{name} कितना लिया?",
              "कुल {kcal} कैलोरी और {price} रुपये।", "{price} रुपये।", "सेव करूँ?",
              "समझ नहीं आया।", "ठीक है, सेव नहीं किया। क्या बदलना है?",
              "सेव हो गया। आज कुल {kcal} कैलोरी।", "सेव हो गया। आज कुल {spent} रुपये खर्च हुए।"),
    "mr-IN": ("मी ऐकलं: {text}.", "सुमारे {kcal} कॅलरी.", "किती पैसे लागले?",
              "सेव्ह झालं. आज एकूण {kcal} कॅलरी आणि {spent} रुपये खर्च.", "{name} किती घेतलं?",
              "एकूण {kcal} कॅलरी आणि {price} रुपये.", "{price} रुपये.", "सेव्ह करू का?",
              "समजलं नाही.", "ठीक आहे, सेव्ह केलं नाही. काय बदलायचं?",
              "सेव्ह झालं. आज एकूण {kcal} कॅलरी.", "सेव्ह झालं. आज एकूण {spent} रुपये खर्च."),
    "gu-IN": ("મેં સાંભળ્યું: {text}.", "લગભગ {kcal} કેલરી.", "કેટલા પૈસા થયા?",
              "સેવ થઈ ગયું. આજે કુલ {kcal} કેલરી અને {spent} રૂપિયા ખર્ચ.", "{name} કેટલું લીધું?",
              "કુલ {kcal} કેલરી અને {price} રૂપિયા.", "{price} રૂપિયા.", "સેવ કરું?",
              "સમજાયું નહીં.", "ઠીક છે, સેવ નથી કર્યું. શું બદલવું છે?",
              "સેવ થઈ ગયું. આજે કુલ {kcal} કેલરી.", "સેવ થઈ ગયું. આજે કુલ {spent} રૂપિયા ખર્ચ."),
    "bn-IN": ("আমি শুনেছি: {text}।", "প্রায় {kcal} ক্যালোরি।", "কত টাকা লেগেছে?",
              "সেভ হয়ে গেছে। আজ মোট {kcal} ক্যালোরি আর {spent} টাকা খরচ।", "{name} কতটা?",
              "মোট {kcal} ক্যালোরি আর {price} টাকা।", "{price} টাকা।", "সেভ করব?",
              "বুঝতে পারিনি।", "ঠিক আছে, সেভ করিনি। কী বদলাব?",
              "সেভ হয়ে গেছে। আজ মোট {kcal} ক্যালোরি।", "সেভ হয়ে গেছে। আজ মোট {spent} টাকা খরচ।"),
    "pa-IN": ("ਮੈਂ ਸੁਣਿਆ: {text}।", "ਲਗਭਗ {kcal} ਕੈਲੋਰੀ।", "ਕਿੰਨੇ ਪੈਸੇ ਲੱਗੇ?",
              "ਸੇਵ ਹੋ ਗਿਆ। ਅੱਜ ਕੁੱਲ {kcal} ਕੈਲੋਰੀ ਅਤੇ {spent} ਰੁਪਏ ਖਰਚ।", "{name} ਕਿੰਨਾ ਲਿਆ?",
              "ਕੁੱਲ {kcal} ਕੈਲੋਰੀ ਅਤੇ {price} ਰੁਪਏ।", "{price} ਰੁਪਏ।", "ਸੇਵ ਕਰਾਂ?",
              "ਸਮਝ ਨਹੀਂ ਆਇਆ।", "ਠੀਕ ਹੈ, ਸੇਵ ਨਹੀਂ ਕੀਤਾ। ਕੀ ਬਦਲਣਾ ਹੈ?",
              "ਸੇਵ ਹੋ ਗਿਆ। ਅੱਜ ਕੁੱਲ {kcal} ਕੈਲੋਰੀ।", "ਸੇਵ ਹੋ ਗਿਆ। ਅੱਜ ਕੁੱਲ {spent} ਰੁਪਏ ਖਰਚ।"),
    "ta-IN": ("நான் கேட்டது: {text}.", "சுமார் {kcal} கலோரி.", "எவ்வளவு செலவானது?",
              "சேமிக்கப்பட்டது. இன்று மொத்தம் {kcal} கலோரி, {spent} ரூபாய் செலவு.", "{name} எவ்வளவு?",
              "மொத்தம் {kcal} கலோரி, {price} ரூபாய்.", "{price} ரூபாய்.", "சேமிக்கட்டுமா?",
              "புரியவில்லை.", "சரி, சேமிக்கவில்லை. எதை மாற்ற வேண்டும்?",
              "சேமிக்கப்பட்டது. இன்று மொத்தம் {kcal} கலோரி.", "சேமிக்கப்பட்டது. இன்று மொத்தம் {spent} ரூபாய் செலவு."),
    "te-IN": ("నేను విన్నది: {text}.", "సుమారు {kcal} కేలరీలు.", "ఎంత ఖర్చయింది?",
              "సేవ్ అయింది. ఈరోజు మొత్తం {kcal} కేలరీలు, {spent} రూపాయల ఖర్చు.", "{name} ఎంత?",
              "మొత్తం {kcal} కేలరీలు, {price} రూపాయలు.", "{price} రూపాయలు.", "సేవ్ చేయనా?",
              "అర్థం కాలేదు.", "సరే, సేవ్ చేయలేదు. ఏం మార్చాలి?",
              "సేవ్ అయింది. ఈరోజు మొత్తం {kcal} కేలరీలు.", "సేవ్ అయింది. ఈరోజు మొత్తం {spent} రూపాయల ఖర్చు."),
    "kn-IN": ("ನಾನು ಕೇಳಿದ್ದು: {text}.", "ಸುಮಾರು {kcal} ಕ್ಯಾಲೊರಿ.", "ಎಷ್ಟು ಖರ್ಚಾಯಿತು?",
              "ಸೇವ್ ಆಗಿದೆ. ಇಂದು ಒಟ್ಟು {kcal} ಕ್ಯಾಲೊರಿ, {spent} ರೂಪಾಯಿ ಖರ್ಚು.", "{name} ಎಷ್ಟು?",
              "ಒಟ್ಟು {kcal} ಕ್ಯಾಲೊರಿ, {price} ರೂಪಾಯಿ.", "{price} ರೂಪಾಯಿ.", "ಸೇವ್ ಮಾಡಲಾ?",
              "ಅರ್ಥವಾಗಲಿಲ್ಲ.", "ಸರಿ, ಸೇವ್ ಮಾಡಿಲ್ಲ. ಏನು ಬದಲಾಯಿಸಬೇಕು?",
              "ಸೇವ್ ಆಗಿದೆ. ಇಂದು ಒಟ್ಟು {kcal} ಕ್ಯಾಲೊರಿ.", "ಸೇವ್ ಆಗಿದೆ. ಇಂದು ಒಟ್ಟು {spent} ರೂಪಾಯಿ ಖರ್ಚು."),
    "ml-IN": ("ഞാൻ കേട്ടത്: {text}.", "ഏകദേശം {kcal} കലോറി.", "എത്ര രൂപ ചെലവായി?",
              "സേവ് ചെയ്തു. ഇന്ന് ആകെ {kcal} കലോറി, {spent} രൂപ ചെലവ്.", "{name} എത്ര?",
              "ആകെ {kcal} കലോറി, {price} രൂപ.", "{price} രൂപ.", "സേവ് ചെയ്യട്ടെ?",
              "മനസ്സിലായില്ല.", "ശരി, സേവ് ചെയ്തില്ല. എന്താണ് മാറ്റേണ്ടത്?",
              "സേവ് ചെയ്തു. ഇന്ന് ആകെ {kcal} കലോറി.", "സേവ് ചെയ്തു. ഇന്ന് ആകെ {spent} രൂപ ചെലവ്."),
    "od-IN": ("ମୁଁ ଶୁଣିଲି: {text}।", "ପ୍ରାୟ {kcal} କ୍ୟାଲୋରୀ।", "କେତେ ଟଙ୍କା ଲାଗିଲା?",
              "ସେଭ୍ ହୋଇଗଲା। ଆଜି ମୋଟ {kcal} କ୍ୟାଲୋରୀ ଏବଂ {spent} ଟଙ୍କା ଖର୍ଚ୍ଚ।", "{name} କେତେ?",
              "ମୋଟ {kcal} କ୍ୟାଲୋରୀ ଏବଂ {price} ଟଙ୍କା।", "{price} ଟଙ୍କା।", "ସେଭ୍ କରିବି?",
              "ବୁଝିପାରିଲି ନାହିଁ।", "ଠିକ୍ ଅଛି, ସେଭ୍ କଲି ନାହିଁ। କ'ଣ ବଦଳାଇବି?",
              "ସେଭ୍ ହୋଇଗଲା। ଆଜି ମୋଟ {kcal} କ୍ୟାଲୋରୀ।", "ସେଭ୍ ହୋଇଗଲା। ଆଜି ମୋଟ {spent} ଟଙ୍କା ଖର୍ଚ୍ଚ।"),
}.items()}

# Letters that show which language something was typed in. The first language is the usual one for that script.
SCRIPTS = [(r"[ऀ-ॿ]", ("hi-IN", "mr-IN", "ne-IN", "kok-IN", "sa-IN", "brx-IN", "mai-IN", "doi-IN", "sd-IN")),
           (r"[ৰৱ]", ("as-IN",)), (r"[ঀ-৿]", ("bn-IN", "as-IN")), (r"[਀-੿]", ("pa-IN",)),
           (r"[઀-૿]", ("gu-IN",)), (r"[଀-୿]", ("od-IN",)), (r"[஀-௿]", ("ta-IN",)),
           (r"[ఀ-౿]", ("te-IN",)), (r"[ಀ-೿]", ("kn-IN",)), (r"[ഀ-ൿ]", ("ml-IN",)),
           (r"[؀-ۿ]", ("ur-IN", "ks-IN", "sd-IN")), (r"[᱐-᱿]", ("sat-IN",)), (r"[ꯀ-꯿]", ("mni-IN",))]


def written_in(text, chosen):
    """The language of a typed text, going by its letters. chosen: the language picked in the app"""
    for letters, languages in SCRIPTS:
        if re.search(letters, text):
            return chosen if chosen in languages else languages[0]
    return "en-IN"


def reply(language, part, **values):
    """One of PARTS as a sentence. Languages without their own sentences get a translation, or English if that fails."""
    values = {k: round(v) if isinstance(v, float) else v for k, v in values.items()}
    if language in REPLIES:
        return REPLIES[language][part].format(**values)
    english = REPLIES["en-IN"][part].format(**values)
    try:
        return ai.translate(english, "en-IN", language)
    except Exception as error:
        print("translate failed:", repr(error))
        return english

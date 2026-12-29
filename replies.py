"""What the app says out loud, in the user's language. ai.speak turns it into sound."""

# language: what was heard, its calories, a question when no price was mentioned, the day after saving
REPLIES = {
    "en-IN": ("I heard: {text}.", "That's about {kcal} calories.", "How much did it cost?",
              "Saved. Today you've had {kcal} calories and spent {spent} rupees."),
    "hi-IN": ("मैंने सुना: {text}।", "लगभग {kcal} कैलोरी।", "कितने पैसे लगे?",
              "सेव हो गया। आज कुल {kcal} कैलोरी और {spent} रुपये खर्च हुए।"),
    "mr-IN": ("मी ऐकलं: {text}.", "सुमारे {kcal} कॅलरी.", "किती पैसे लागले?",
              "सेव्ह झालं. आज एकूण {kcal} कॅलरी आणि {spent} रुपये खर्च."),
    "gu-IN": ("મેં સાંભળ્યું: {text}.", "લગભગ {kcal} કેલરી.", "કેટલા પૈસા થયા?",
              "સેવ થઈ ગયું. આજે કુલ {kcal} કેલરી અને {spent} રૂપિયા ખર્ચ."),
    "bn-IN": ("আমি শুনেছি: {text}।", "প্রায় {kcal} ক্যালোরি।", "কত টাকা লেগেছে?",
              "সেভ হয়ে গেছে। আজ মোট {kcal} ক্যালোরি আর {spent} টাকা খরচ।"),
    "pa-IN": ("ਮੈਂ ਸੁਣਿਆ: {text}।", "ਲਗਭਗ {kcal} ਕੈਲੋਰੀ।", "ਕਿੰਨੇ ਪੈਸੇ ਲੱਗੇ?",
              "ਸੇਵ ਹੋ ਗਿਆ। ਅੱਜ ਕੁੱਲ {kcal} ਕੈਲੋਰੀ ਅਤੇ {spent} ਰੁਪਏ ਖਰਚ।"),
    "ta-IN": ("நான் கேட்டது: {text}.", "சுமார் {kcal} கலோரி.", "எவ்வளவு செலவானது?",
              "சேமிக்கப்பட்டது. இன்று மொத்தம் {kcal} கலோரி, {spent} ரூபாய் செலவு."),
    "te-IN": ("నేను విన్నది: {text}.", "సుమారు {kcal} కేలరీలు.", "ఎంత ఖర్చయింది?",
              "సేవ్ అయింది. ఈరోజు మొత్తం {kcal} కేలరీలు, {spent} రూపాయల ఖర్చు."),
    "kn-IN": ("ನಾನು ಕೇಳಿದ್ದು: {text}.", "ಸುಮಾರು {kcal} ಕ್ಯಾಲೊರಿ.", "ಎಷ್ಟು ಖರ್ಚಾಯಿತು?",
              "ಸೇವ್ ಆಗಿದೆ. ಇಂದು ಒಟ್ಟು {kcal} ಕ್ಯಾಲೊರಿ, {spent} ರೂಪಾಯಿ ಖರ್ಚು."),
    "ml-IN": ("ഞാൻ കേട്ടത്: {text}.", "ഏകദേശം {kcal} കലോറി.", "എത്ര രൂപ ചെലവായി?",
              "സേവ് ചെയ്തു. ഇന്ന് ആകെ {kcal} കലോറി, {spent} രൂപ ചെലവ്."),
    "od-IN": ("ମୁଁ ଶୁଣିଲି: {text}।", "ପ୍ରାୟ {kcal} କ୍ୟାଲୋରୀ।", "କେତେ ଟଙ୍କା ଲାଗିଲା?",
              "ସେଭ୍ ହୋଇଗଲା। ଆଜି ମୋଟ {kcal} କ୍ୟାଲୋରୀ ଏବଂ {spent} ଟଙ୍କା ଖର୍ଚ୍ଚ।"),
}


def check_entry(language, text, kcal, needs_price):
    """Read back an entry before it's saved. kcal is 0 or None when it isn't known or wanted."""
    heard, calories, ask_price, _ = REPLIES[language]
    parts = [heard.format(text=text.strip(" .।"))]
    if kcal:
        parts.append(calories.format(kcal=round(kcal)))
    if needs_price:
        parts.append(ask_price)
    return " ".join(parts)


def day_totals(language, kcal, spent):
    return REPLIES[language][3].format(kcal=round(kcal), spent=round(spent))

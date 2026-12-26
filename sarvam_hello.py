from pathlib import Path

from sarvamai import SarvamAI

# Read SARVAM_API_KEY from the .env file next to this script.
env_file = Path(__file__).with_name(".env")
env = dict(line.split("=", 1) for line in env_file.read_text(encoding="utf-8-sig").splitlines() if "=" in line)
api_key = env["SARVAM_API_KEY"].strip().strip("\"'")

client = SarvamAI(api_subscription_key=api_key)

response = client.chat.completions(
    model="sarvam-105b",
    messages=[{"role": "user", "content": "Say hello in Hindi, in one short sentence."}],
)
print(response.choices[0].message.content)

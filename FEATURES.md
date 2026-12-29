# Future features

In build order, most essential first. Tick items off as they are built, and move them if priorities change.

## 1. Essential: the app isn't reliable or ready to show without these

- [x] 1. Change any detail before saving: calories, macros, price, quantity, name
- [x] 2. Ask for the quantity when it wasn't mentioned, instead of assuming 1
- [x] 3. When no price is given and it can't be known, such as street food or a restaurant dish: ask the user
- [x] 4. Match packaged foods only when a specific brand or branded product is named, such as "Balaji" or "Maggi". Plain names such as "chips" or "cookies" never match a packaged food
- [x] 5. Prices for packaged items in `food.db`, used when no price is given
- [x] 6. Basics with no good match: egg, milk, banana, curd, vada pav, plain momos
- [x] 7. Log only money or only calories, when the user doesn't want to log the other one
- [x] 8. Fill in an estimated quantity and weight for every item instead of showing "?", marked as an estimate and easy to change
- [ ] 9. Deployment: publish the app as a live link on Streamlit Community Cloud. Entries already survive a restart (the browser keeps a copy), so only the publishing is left
- [x] 10. Spoken replies: read back the entry and the day's totals (Bulbul v4 Flash)

## 2. Important: makes the demo strong

- [x] 11. Layout that works well on a phone
- [x] 12. Dashboard: past days and charts for calories and spending. Both the Money and Food pages have a 7-day chart and past days
- [x] 13. Insights that join both logs, such as protein per rupee
- [x] 14. Pack weights for popular snacks (about 2,200 packets now have one from Open Food Facts)
- [ ] 15. For "1 pack" of a packaged item, find the pack's weight on the internet when it isn't in `food.db`. Barcode lookup and packet label photos now give the real weight. Finding it from the name alone needs a search service
- [x] 16. Follow-up questions in the user's language when a quantity or price is missing
- [x] 17. Quick-add list of commonly eaten items (AI page), and custom shortcuts for frequent purchases (Money page)
- [x] 18. Food detail screen, opened by tapping a food: amount, a list of portions that suit that food with their weights (g, piece, katori, plate), meal (breakfast, lunch, dinner, snack), Delete and Save, a summary of calories, fat, carbs and protein, and a full nutrition table that updates with the portion
- [x] 19. Edit or delete a saved entry

## 3. Nice to have: if there is time before 29 Dec

- [x] 20. Remember the price and portion from past entries
- [x] 21. More regional dish names
- [x] 22. Confirm an entry by saying yes or no
- [ ] 23. Search the internet for the price of a fixed-price item that isn't in `food.db`
- [ ] 24. Web search for unknown foods, shown as an estimated range
- [x] 25. The 12 languages with voice input and text replies: Assamese, Urdu, Nepali, Konkani, Kashmiri, Sindhi, Sanskrit, Santali, Manipuri, Bodo, Maithili, Dogri
- [x] 26. Photo of a nutrition label (Sarvam Document AI)
- [x] 27. Restaurant and dhaba versions of dishes (already in the Katori data)

## 4. Optional: after the hackathon

- [x] 28. Open Food Facts, for more packaged foods and barcodes
- [x] 29. Daily calorie goal and budget
- [ ] 30. Auth: sign in with Google, so the same log opens on any device. Needs a Google sign-in client and online storage for entries, because the live link's server can lose its files
- [x] 31. Bill scanning
- [x] 32. Hands-free voice mode
- [ ] 33. Native mobile app

## Added on 29 Dec

- [x] 34. Use only the food tracker, only the money tracker, or both. Each works fully by itself
- [x] 35. Demo mode: two weeks of sample data in one tap, kept apart from your own log. Add `?demo=1` to the link to open it directly
- [x] 36. Ask your log by voice or typing, such as "Is hafte chai pe kitna kharcha hua?"
- [x] 37. "What should I eat?": meals that fit the calories and money left today
- [x] 38. Money page: average spend by day of the week, purchase sizes, what you buy most, and a CSV download

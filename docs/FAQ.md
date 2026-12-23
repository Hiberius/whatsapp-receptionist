# Questions people ask

### Is there an open-source WhatsApp bot for appointments?

This one, under the MIT license. It answers customers, quotes your prices, books, moves and cancels appointments, sends reminders and calls a person when it should. You can use it for your business, change it, or run it for your clients.

### Can customers book an appointment on WhatsApp?

Yes, without leaving the chat. They write as they normally would, choose one of the times offered, and the appointment is in your calendar. The times are computed from your opening hours, the length of the service and what is already booked.

### Are WhatsApp bots allowed?

Through the official WhatsApp Business API, yes, and that is what this uses. Automating a personal account is what gets numbers blocked, and nothing here does it.

Since January 2026 Meta [bars general-purpose assistants](https://techcrunch.com/2025/10/18/whatssapp-changes-its-terms-to-bar-general-purpose-chatbots-from-its-platform/) from the API: products where chatting with an AI is the product. A business that uses AI to serve its own customers is not what the rule is about. Your part of the deal is to write first only through approved templates, and to stop when somebody asks. The app does both.

### What does it cost to run?

The software is free. You pay for the services under it: a WhatsApp number through 360dialog, a Supabase database, Claude, and a place to run it. [The table in the deployment guide](DEPLOYMENT.md#what-you-need) has the prices we found.

Since October 2026 Meta charges for replies too, after the first 1,000 a month for each number. Many calculators online still say that replies are free.

### How is it different from Meta Business Agent?

Meta's own agent lives inside the WhatsApp Business app and is quicker to switch on. It answers and, [with a calendar connected](https://faq.whatsapp.com/1474886260686868), it books. On the API it is [billed by the token](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing), about 4 to 5 US cents a message by Meta's own estimate.

With this one the rules are yours to read and change, the conversations are in your database, and you choose who gets called and when. In exchange you have to run it, or have it run.

### How is it different from an n8n workflow?

n8n is a tool to connect services, and people build WhatsApp bots with it. You draw the flow and you own every corner case: two people taking the same slot, the reminder that must not go out, the customer who wrote STOP, the 24-hour window. Here those are already written and tested.

The licenses differ as well. n8n is [fair-code](https://docs.n8n.io/n8n-community-license/sustainable-use-license): free inside your company, with limits on offering it to clients. This is MIT.

### Can I use my current number?

A number works either with the WhatsApp Business app or with the API. 360dialog can [run both on the same number](https://360dialog.com/blog/whatsapp-coexistence/) in some cases: ask them before you move a number that customers already know.

### Which languages does it speak?

English and Italian, in the language of the message. A model could reply in others, but the parts that must not be wrong are written by hand: dates, times, emergencies, STOP. Adding a language means adding those, in [`booking-language/`](../src/server/ai/booking-language/) and [`messages/`](../src/server/messages/). We would be glad to have more.

### Which model does it use? Can I change it?

Claude Opus 5.6 writes the replies and Claude Haiku 5.5 sorts the messages. Two settings, `ANTHROPIC_MODEL_PRIMARY` and `ANTHROPIC_MODEL_FAST`, choose other Claude models. Another provider needs a class with one method, next to [`anthropic-adapter.ts`](../src/server/ai/anthropic-adapter.ts).

### Does it work without AI?

Yes. Without a key it still books, answers about prices and hours, and calls a person, with fixed rules. It understands fewer ways of saying things.

### Can it invent a price or a free slot?

Free times are computed by code. When a model writes the answer, code checks every amount of money in it: if one is not in your settings or notes, the answer is thrown away and the prices from your settings go out instead. For everything else the model has your settings, your notes and the instruction to say so when the answer is not there. It can still get something wrong, so read the conversations of the first weeks.

### What happens in an emergency?

The assistant does not try to help. A list of warning signs, in both languages, sends the conversation to a person before any model reads it. The customer is told to call the emergency number if it is one, and your team gets an email if you have connected an email service. If the list misses it, the model is told to call a person as well.

No list catches every way of describing an emergency. Try it with the words your customers use, and add what is missing in [`sensitive-signals.ts`](../src/server/ai/sensitive-signals.ts). It is a safety net for a front desk. It is not an emergency service.

### Does it understand voice notes?

Yes, if you connect ElevenLabs. They are transcribed and answered in writing. When the recording is empty or unclear, a person is asked to listen.

### Can it answer the phone?

No. It works in writing, on WhatsApp.

### Do customers know that they are talking to an AI?

The first reply of a conversation says so. You can switch that off in the settings. Before you do, check the law where you are: in the European Union the AI Act asks for it.

### Is it GDPR compliant?

Compliance belongs to a business, and software can only help. What is here: exports and deletion for a customer and for a whole business, a limit on how long data is kept, encrypted keys, logs without personal data, and one region for the functions. What stays with you: contracts with the services you use, a legal basis, and your privacy notice. We are not lawyers.

### Can I run it for several businesses?

Yes. Each one has its own number, settings, notes and conversations, and its data is kept apart from the others. There are plans with monthly limits if you want to charge for it.

### Can I change the name and the look?

Yes. The name is `NEXT_PUBLIC_APP_NAME`, the colors are in [`tokens.css`](../src/styles/tokens.css). MIT asks you to keep the copyright notice in the code.

### Can you set it up for us?

Yes. We are Generation L, and [this is what we do](../README.md#work-with-us).

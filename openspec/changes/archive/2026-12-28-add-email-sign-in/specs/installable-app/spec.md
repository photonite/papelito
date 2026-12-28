## ADDED Requirements

### Requirement: Email sign-in stays in the app
A person who asks for a sign-in email from the installed app SHALL be able to finish signing in inside the installed app by entering the code. Following the email's link SHALL sign them in wherever the link opens.

#### Scenario: Code in the installed app
- **WHEN** Lena, in the installed app on her iPhone, asks for a sign-in email and types its code
- **THEN** she is signed in inside the installed app, on the page she was going to

#### Scenario: Link opens the browser
- **WHEN** Lena instead taps the email's link and it opens in Safari
- **THEN** she is signed in in Safari, and the installed app still shows the code screen where she can enter the code

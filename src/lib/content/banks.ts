/**
 * Question banks. Seeded into the database by scripts/gen-content.ts →
 * db/migrations/0005_content.sql. Quiz answers go to a PRIVATE table and are
 * never sent to browsers before the round is over.
 * `{their}` in couple prompts becomes "your" for the subject and "<Name>'s"
 * for the partner predicting.
 */
type Q = [question: string, options: [string, string, string, string], answer: 0 | 1 | 2 | 3];

export const QUIZ: Record<"general" | "science" | "geography" | "tech" | "india", Q[]> = {
  general: [
    ["How many continents are there?", ["5", "6", "7", "8"], 2],
    ["Which is the largest ocean on Earth?", ["Atlantic", "Indian", "Arctic", "Pacific"], 3],
    ["How many sides does a hexagon have?", ["5", "6", "7", "8"], 1],
    ["Who painted the Mona Lisa?", ["Michelangelo", "Leonardo da Vinci", "Raphael", "Vincent van Gogh"], 1],
    ["How many colours are in a rainbow?", ["5", "6", "7", "9"], 2],
    ["How many days are in a leap year?", ["364", "365", "366", "367"], 2],
    ["Which planet is called the Red Planet?", ["Venus", "Mars", "Jupiter", "Mercury"], 1],
    ["What is the hardest natural substance?", ["Gold", "Iron", "Quartz", "Diamond"], 3],
    ["How many players does a football (soccer) team have on the field?", ["9", "10", "11", "12"], 2],
    ["Who wrote Romeo and Juliet?", ["Charles Dickens", "William Shakespeare", "Jane Austen", "Mark Twain"], 1],
    ["At what temperature does water freeze in Celsius?", ["-10°C", "0°C", "4°C", "32°C"], 1],
    ["How many minutes are in a day?", ["1,200", "1,440", "1,600", "2,400"], 1],
  ],
  science: [
    ["What is the chemical symbol for gold?", ["Go", "Gd", "Au", "Ag"], 2],
    ["Which gas do plants absorb from the air?", ["Oxygen", "Nitrogen", "Carbon dioxide", "Helium"], 2],
    ["Which part of the cell is called its powerhouse?", ["Nucleus", "Mitochondria", "Ribosome", "Cell wall"], 1],
    ["Roughly how fast does light travel?", ["3,000 km/s", "30,000 km/s", "300,000 km/s", "3,000,000 km/s"], 2],
    ["What is the atomic number of carbon?", ["4", "6", "8", "12"], 1],
    ["What is the largest organ of the human body?", ["Liver", "Brain", "Skin", "Lungs"], 2],
    ["Which planet is closest to the Sun?", ["Venus", "Mercury", "Earth", "Mars"], 1],
    ["What is the unit of electrical resistance?", ["Volt", "Watt", "Ampere", "Ohm"], 3],
    ["How many bones are in the adult human body?", ["186", "206", "226", "306"], 1],
    ["Which blood type is the universal donor?", ["A positive", "AB positive", "O negative", "B negative"], 2],
    ["At sea level, water boils at what temperature in Fahrenheit?", ["100°F", "180°F", "212°F", "250°F"], 2],
    ["Who developed the theory of relativity?", ["Isaac Newton", "Albert Einstein", "Niels Bohr", "Galileo Galilei"], 1],
  ],
  geography: [
    ["What is the capital of Australia?", ["Sydney", "Melbourne", "Canberra", "Perth"], 2],
    ["What is the largest hot desert in the world?", ["Gobi", "Kalahari", "Thar", "Sahara"], 3],
    ["What is the capital of Canada?", ["Toronto", "Ottawa", "Vancouver", "Montreal"], 1],
    ["What is the highest mountain above sea level?", ["K2", "Kangchenjunga", "Mount Everest", "Makalu"], 2],
    ["Which country is home to the Great Barrier Reef?", ["Indonesia", "Australia", "Philippines", "New Zealand"], 1],
    ["What is the currency of Japan?", ["Yuan", "Won", "Yen", "Ringgit"], 2],
    ["What is the smallest country by area?", ["Monaco", "Vatican City", "San Marino", "Malta"], 1],
    ["Mount Kilimanjaro is in which country?", ["Kenya", "Uganda", "Tanzania", "Ethiopia"], 2],
    ["What is the capital of Brazil?", ["Rio de Janeiro", "São Paulo", "Brasília", "Salvador"], 2],
    ["Which strait separates Europe and Africa?", ["Bosphorus", "Strait of Gibraltar", "Strait of Hormuz", "Strait of Malacca"], 1],
    ["What is the capital of Japan?", ["Osaka", "Kyoto", "Tokyo", "Hiroshima"], 2],
    ["Which river flows through Cairo?", ["Tigris", "Nile", "Euphrates", "Congo"], 1],
  ],
  tech: [
    ["What does CPU stand for?", ["Central Processing Unit", "Computer Personal Unit", "Central Program Utility", "Core Processing Unit"], 0],
    ["What does HTML stand for?", ["HighText Machine Language", "HyperText Markup Language", "HyperTool Multi Language", "Home Text Markup Language"], 1],
    ["Who co-founded Apple with Steve Jobs?", ["Bill Gates", "Steve Wozniak", "Larry Page", "Paul Allen"], 1],
    ["What is the number 5 in binary?", ["100", "101", "110", "111"], 1],
    ["Which HTTP status code means Not Found?", ["200", "301", "404", "500"], 2],
    ["Which language uses the .py file extension?", ["Perl", "PHP", "Python", "PowerShell"], 2],
    ["How many bits are in a byte?", ["4", "8", "16", "32"], 1],
    ["What does RAM stand for?", ["Read Access Memory", "Random Access Memory", "Rapid Action Memory", "Run Access Module"], 1],
    ["Who invented the World Wide Web?", ["Vint Cerf", "Tim Berners-Lee", "Alan Turing", "Linus Torvalds"], 1],
    ["SQL is mainly used to work with what?", ["Images", "Databases", "Spreadsheets only", "Audio"], 1],
    ["Which character starts a CSS id selector?", [".", "#", "@", "*"], 1],
    ["Which company develops the Android operating system?", ["Apple", "Microsoft", "Google", "Samsung"], 2],
  ],
  india: [
    ["What is India's national animal?", ["Lion", "Elephant", "Tiger", "Peacock"], 2],
    ["What is the capital of Assam?", ["Guwahati", "Dispur", "Shillong", "Jorhat"], 1],
    ["Who wrote 'Jana Gana Mana'?", ["Bankim Chandra Chatterjee", "Rabindranath Tagore", "Sarojini Naidu", "Muhammad Iqbal"], 1],
    ["Which is the longest river in India?", ["Yamuna", "Godavari", "Brahmaputra", "Ganga"], 3],
    ["Kaziranga National Park is famous for which animal?", ["Asiatic lion", "One-horned rhinoceros", "Snow leopard", "Red panda"], 1],
    ["In which year did India become independent?", ["1945", "1947", "1950", "1952"], 1],
    ["Which state is known as the Land of Five Rivers?", ["Haryana", "Punjab", "Gujarat", "Bihar"], 1],
    ["Sattriya is a classical dance from which state?", ["Odisha", "Kerala", "Assam", "Manipur"], 2],
    ["The Taj Mahal is in which city?", ["Delhi", "Jaipur", "Agra", "Lucknow"], 2],
    ["Who was the first Indian to travel to space?", ["Kalpana Chawla", "Rakesh Sharma", "Sunita Williams", "Ravish Malhotra"], 1],
    ["Bihu is mainly celebrated in which state?", ["West Bengal", "Assam", "Tripura", "Sikkim"], 1],
    ["What is the currency of India?", ["Taka", "Rupee", "Rupiah", "Dinar"], 1],
  ],
};

export const WYR: [string, string][] = [
  ["Always be 10 minutes late", "Always be 20 minutes early"],
  ["Live by the beach", "Live in the mountains"],
  ["Have unlimited free flights", "Have unlimited free food"],
  ["Only text for a year", "Only call for a year"],
  ["Read minds", "Be invisible"],
  ["Never use social media again", "Never watch a film again"],
  ["Have a rewind button for life", "Have a pause button for life"],
  ["Be famous but broke", "Be rich but unknown"],
  ["Explore space", "Explore the deep ocean"],
  ["Give up chai", "Give up coffee"],
  ["Live without music", "Live without movies"],
  ["Always know the time", "Always know the way home"],
  ["Have a personal chef", "Have a personal driver"],
  ["Speak every language", "Play every instrument"],
  ["Holiday somewhere hot", "Holiday somewhere snowy"],
  ["Lose your phone for a week", "Lose your wallet for a day"],
  ["Live in the past", "Live in the future"],
  ["Have a dog", "Have a cat"],
  ["Watch the sunrise", "Watch the sunset"],
  ["Be a superhero", "Be a wizard"],
  ["Win a quiz show", "Win a dance contest"],
  ["Never feel cold again", "Never feel tired again"],
  ["Eat only sweet food", "Eat only spicy food"],
  ["Travel by train across a country", "Travel by plane around the world"],
  ["Have a big wedding", "Elope somewhere beautiful"],
];

export const THIS_OR_THAT: [string, string][] = [
  ["Mountains", "Beaches"], ["Tea", "Coffee"], ["Morning", "Night"], ["Pizza", "Biryani"], ["Movies", "Series"],
  ["Texting", "Calling"], ["Sweet", "Savoury"], ["Rain", "Sunshine"], ["Books", "Podcasts"], ["Cooking at home", "Eating out"],
  ["Road trip", "Flight"], ["Dogs", "Cats"], ["Summer", "Winter"], ["Party", "Quiet night in"], ["Hugs", "Kisses"],
  ["Surprises", "Plans"], ["Sneakers", "Sandals"], ["Momos", "Samosa"], ["Board games", "Video games"], ["City break", "Countryside"],
  ["Love letters", "Voice notes"], ["Breakfast in bed", "Dinner date"], ["Comedy", "Horror"], ["Ice cream", "Chocolate"], ["Sunrise walk", "Midnight drive"],
];

export const MORE_LIKELY: string[] = [
  "Who is more likely to fall asleep during a movie?", "Who is more likely to forget an anniversary?",
  "Who is more likely to cry at a sad film?", "Who is more likely to start an argument over food?",
  "Who is more likely to plan a surprise trip?", "Who is more likely to get lost with GPS on?",
  "Who is more likely to say sorry first?", "Who is more likely to spend too much while shopping?",
  "Who is more likely to sing in the shower?", "Who is more likely to adopt a pet without asking?",
  "Who is more likely to text first in the morning?", "Who is more likely to binge a whole series in a day?",
  "Who is more likely to be late to a date?", "Who is more likely to eat the last slice?",
  "Who is more likely to laugh at their own joke?", "Who is more likely to remember small details?",
  "Who is more likely to become famous?", "Who is more likely to stay up past 3am?",
  "Who is more likely to cook something fancy?", "Who is more likely to win an argument?",
];

export const KNOW_ME: [string, [string, string, string, string]][] = [
  ["What's {their} ideal weekend?", ["Sleeping in", "An adventure outdoors", "Hanging out with friends", "Binge-watching"]],
  ["What would {their} dream holiday be?", ["Beach resort", "Snowy mountains", "Big city", "Road trip"]],
  ["What's {their} biggest pet peeve?", ["Loud chewing", "Lateness", "Slow walkers", "Messy rooms"]],
  ["How do {their} friends describe them?", ["Funny", "Caring", "Smart", "Chaotic"]],
  ["What's {their} go-to comfort activity?", ["Music", "Food", "Sleep", "Talking to someone"]],
  ["What would {their} superpower be?", ["Flying", "Teleporting", "Mind reading", "Time travel"]],
  ["What's {their} love language?", ["Words", "Quality time", "Gifts", "Touch"]],
  ["What scares {their} self the most?", ["Heights", "The dark", "Insects", "Public speaking"]],
  ["What would {their} dream job be?", ["Creator", "Traveller", "Entrepreneur", "Scientist"]],
  ["What's {their} morning mood?", ["Ready to go", "Don't talk to me", "Needs chai first", "Still asleep"]],
  ["How do {their} handle stress?", ["Talk it out", "Go quiet", "Exercise", "Eat snacks"]],
  ["What's {their} perfect date?", ["Candlelight dinner", "Movie night", "Long walk", "Something adventurous"]],
  ["What does {their} phone have most of?", ["Photos", "Unread messages", "Apps", "Screenshots"]],
  ["What's {their} guilty pleasure?", ["Reality TV", "Junk food", "Online shopping", "Napping"]],
  ["Which gift would {their} love most?", ["Something handmade", "Gadgets", "Clothes", "An experience"]],
];

export const FAV: [string, [string, string, string, string]][] = [
  ["What's {their} favourite season?", ["Spring", "Summer", "Monsoon", "Winter"]],
  ["What's {their} favourite cuisine?", ["Indian", "Chinese", "Italian", "Japanese"]],
  ["What's {their} favourite time of day?", ["Early morning", "Afternoon", "Evening", "Late night"]],
  ["What's {their} favourite drink?", ["Chai", "Coffee", "Juice", "Cold drink"]],
  ["What's {their} favourite film genre?", ["Romance", "Action", "Comedy", "Thriller"]],
  ["What's {their} favourite dessert?", ["Ice cream", "Gulab jamun", "Cake", "Chocolate"]],
  ["What's {their} favourite colour family?", ["Blues", "Reds & pinks", "Greens", "Black & white"]],
  ["What's {their} favourite way to travel?", ["Train", "Plane", "Car", "Bike"]],
  ["What's {their} favourite snack?", ["Chips", "Momos", "Fruit", "Biscuits"]],
  ["What's {their} favourite music mood?", ["Romantic", "Party", "Chill", "Sad songs"]],
  ["What's {their} favourite place to relax?", ["Bed", "Café", "Park", "Rooftop"]],
  ["What's {their} favourite kind of weather?", ["Sunny", "Rainy", "Cloudy", "Foggy"]],
  ["What's {their} favourite app?", ["Instagram", "YouTube", "WhatsApp", "Spotify"]],
  ["What's {their} favourite pet?", ["Dog", "Cat", "Bird", "Fish"]],
  ["What's {their} favourite festival?", ["Diwali", "Holi", "Bihu", "Christmas"]],
];

export const TRIVIA: string[] = [
  "Who said 'I love you' first?", "Who sent the first message?", "Who is the better cook?",
  "Who takes longer to get ready?", "Who is the bigger foodie?", "Who planned our first date?",
  "Who falls asleep first on calls?", "Who gets jealous more easily?", "Who is the better driver?",
  "Who gives the best advice?", "Who is more romantic?", "Who remembers our first conversation better?",
];

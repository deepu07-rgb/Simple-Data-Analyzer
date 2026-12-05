// A third, fresh set of questions (different columns and wording from sets A and B), written BEFORE the rules were widened, so it measures real gains
// and not memorised questions. Same format: [question, intent, measure, by, fn, filters]; "none" = the chat should refuse.
const HINDI = {
  headers: ['ब्लॉक', 'योजना', 'वर्ग', 'आवेदन', 'स्वीकृत_राशि', 'तिथि'],
  make(i) {
    const B = ['अजमेर', 'जयपुर', 'पाली', 'नागौर'], Y = ['पेंशन', 'छात्रवृत्ति', 'आवास'], V = ['सामान्य', 'महिला', 'दिव्यांग'], m = String(1 + ((i * 5) % 12)).padStart(2, '0');
    return [B[i % 4], Y[(i * 7) % 3], V[(i * 5) % 3], String(1 + (i * 11) % 40), String(1000 + (i * 173) % 9000), `2025-${m}-${String(1 + i % 28).padStart(2, '0')}`];
  },
  qs: [
    ['कुल स्वीकृत राशि कितनी है', 'agg', 'स्वीकृत_राशि', null, 'sum', {}],
    ['अजमेर की कुल स्वीकृत राशि', 'agg', 'स्वीकृत_राशि', null, 'sum', { 'ब्लॉक': 'अजमेर' }],
    ['वर्ग के अनुसार औसत राशि', 'agg_by', 'स्वीकृत_राशि', 'वर्ग', 'avg', {}],
    ['किस ब्लॉक में सबसे ज्यादा राशि है', 'top', 'स्वीकृत_राशि', 'ब्लॉक', 'sum', {}],
    ['सबसे कम राशि किस योजना में है', 'top', 'स्वीकृत_राशि', 'योजना', 'sum', {}],
    ['महिला वर्ग के कितने आवेदन हैं', 'count', null, null, null, { 'वर्ग': 'महिला' }],
    ['योजना के अनुसार आवेदनों की संख्या', 'count_by', null, 'योजना', null, {}],
    ['हर महीने कुल राशि', 'trend', 'स्वीकृत_राशि', 'तिथि', 'sum', {}],
    ['राशि और आवेदन में क्या संबंध है', 'corr', 'स्वीकृत_राशि', 'आवेदन', null, {}],
    ['सामान्य वर्ग की औसत राशि', 'agg', 'स्वीकृत_राशि', null, 'avg', { 'वर्ग': 'सामान्य' }],
    ['ब्लॉकवार कुल आवेदन', 'agg_by', 'आवेदन', 'ब्लॉक', 'sum', {}],
    ['पेंशन में जयपुर को कितना पैसा मिला', 'agg', 'स्वीकृत_राशि', null, 'sum', { 'योजना': 'पेंशन', 'ब्लॉक': 'जयपुर' }],
    ['दिव्यांगों की कितनी पंक्तियाँ हैं', 'count', null, null, null, { 'वर्ग': 'दिव्यांग' }],
    ['kul swikrit rashi kitni hai', 'agg', 'स्वीकृत_राशि', null, 'sum', {}],
    ['ajmer ki kul rashi', 'agg', 'स्वीकृत_राशि', null, 'sum', { 'ब्लॉक': 'अजमेर' }],
    ['varg ke hisab se ausat rashi', 'agg_by', 'स्वीकृत_राशि', 'वर्ग', 'avg', {}],
    ['kis block mein sabse zyada rashi hai', 'top', 'स्वीकृत_राशि', 'ब्लॉक', 'sum', {}],
    ['sabse kam rashi kis yojana mein hai', 'top', 'स्वीकृत_राशि', 'योजना', 'sum', {}],
    ['mahila varg ke kitne avedan hain', 'count', null, null, null, { 'वर्ग': 'महिला' }],
    ['yojana ke hisab se avedan ki ginti', 'count_by', null, 'योजना', null, {}],
    ['har mahine kul rashi', 'trend', 'स्वीकृत_राशि', 'तिथि', 'sum', {}],
    ['rashi aur avedan mein kya sambandh hai', 'corr', 'स्वीकृत_राशि', 'आवेदन', null, {}],
    ['samanya varg ki ausat rashi', 'agg', 'स्वीकृत_राशि', null, 'avg', { 'वर्ग': 'सामान्य' }],
    ['blockwise kul avedan', 'agg_by', 'आवेदन', 'ब्लॉक', 'sum', {}],
    ['pension mein jaipur ko kitna paisa mila', 'agg', 'स्वीकृत_राशि', null, 'sum', { 'योजना': 'पेंशन', 'ब्लॉक': 'जयपुर' }],
    ['pali ka kul paisa', 'agg', 'स्वीकृत_राशि', null, 'sum', { 'ब्लॉक': 'पाली' }],
    ['aaj mausam kaisa hai', 'none', null, null, null, {}],
  ],
};
const ENGLISH = {
  headers: ['Store', 'Item', 'Payment_Mode', 'Quantity', 'Price', 'Total_Bill', 'Date'],
  make(i) {
    const S = ['Jaipur', 'Kota', 'Ajmer', 'Pali'], It = ['Rice', 'Wheat', 'Sugar', 'Oil', 'Tea'], P = ['Cash', 'UPI', 'Card'], q = 1 + (i * 3) % 20, pr = 20 + (i * 29) % 480, m = String(1 + ((i * 7) % 12)).padStart(2, '0');
    return [S[i % 4], It[(i * 3) % 5], P[(i * 5) % 3], q, pr, q * pr, `2025-${m}-${String(1 + i % 28).padStart(2, '0')}`];
  },
  qs: [
    ['what is the total bill', 'agg', 'Total_Bill', null, 'sum', {}],
    ['how much money did the Jaipur store make', 'agg', 'Total_Bill', null, 'sum', { Store: 'Jaipur' }],
    ['average quantity per order', 'agg', 'Quantity', null, 'avg', {}],
    ['which store earns the most', 'top', 'Total_Bill', 'Store', 'sum', {}],
    ['which item has the lowest total bill', 'top', 'Total_Bill', 'Item', 'sum', {}],
    ['total bill by payment mode', 'agg_by', 'Total_Bill', 'Payment_Mode', 'sum', {}],
    ['how many orders were paid by UPI', 'count', null, null, null, { Payment_Mode: 'UPI' }],
    ['how many rows are there', 'count', null, null, null, {}],
    ['average price of tea', 'agg', 'Price', null, 'avg', { Item: 'Tea' }],
    ['does quantity go with total bill', 'corr', 'Total_Bill', 'Quantity', null, {}],
    ['monthly total bill', 'trend', 'Total_Bill', 'Date', 'sum', {}],
    ['total quantity of oil', 'agg', 'Quantity', null, 'sum', { Item: 'Oil' }],
    ['average bill for each store', 'agg_by', 'Total_Bill', 'Store', 'avg', {}],
    ['how many cash payments in Ajmer', 'count', null, null, null, { Payment_Mode: 'Cash', Store: 'Ajmer' }],
    ['total bill for card payments', 'agg', 'Total_Bill', null, 'sum', { Payment_Mode: 'Card' }],
    ['tell me the average price by item', 'agg_by', 'Price', 'Item', 'avg', {}],
    ['number of orders per store', 'count_by', null, 'Store', null, {}],
    ['is price related to quantity', 'corr', 'Price', 'Quantity', null, {}],
    ['what did Pali spend on rice', 'agg', 'Total_Bill', null, 'sum', { Store: 'Pali', Item: 'Rice' }],
    ['which store has the highest average price', 'top', 'Price', 'Store', 'avg', {}],
    ['what is the average price', 'agg', 'Price', null, 'avg', {}],
    ['how much did we earn from sugar', 'agg', 'Total_Bill', null, 'sum', { Item: 'Sugar' }],
    ['which item sells the most', 'top', 'Quantity', 'Item', 'sum', {}],
    ['what is the weather today', 'none', null, null, null, {}],
  ],
};
module.exports = { HINDI, ENGLISH };

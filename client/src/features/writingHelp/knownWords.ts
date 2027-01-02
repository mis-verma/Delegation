const words = (text: string): ReadonlySet<string> => new Set(text.split(/\s+/).filter(Boolean));

/** One of these in a sentence means it is Hindi in English letters. Words that are English too, such as "me" or "par", are not here. */
export const HINDI_MARKERS = words(`
  hai hain hoon hu tha thi ka ki ke ko ne se mein nahi nahin nhi mat kar karo karna karke karne kiya kiye kya kyu kyun kyon
  gaya gayi gaye raha rahi rahe rahega rahegi rahenge hua hui hue hoga hogi honge hona hota hoti hote
  aur bhi sirf abhi aaj kal parso subah shaam raat din kab kahan yahan wahan yaha waha jab tab agar lekin magar phir fir
  mujhe tujhe hume humko unko usko isko mera meri mere tera teri hamara hamari aap aapka tum hum yeh woh wo vo unka uska iska
  chahiye chaiye dena diya lena liya lagana laga lagi lage rakhna rakha rakho dekho dekhna dekha bolo bola bolna batao bataya
  sab sabhi kuch koi bahut bohot thoda zyada jyada accha acha theek thik sahi galat galti wala wali wale saath sath liye tak
`);

/** Words the shops use that no English dictionary has. */
export const BUSINESS_WORDS = words(`
  ji sir madam bhaiya didi pls plz msg msgs mins min hrs pcs pc nos no qty amt approx info asap ok okay etc dept mgr
  rs inr gst pos upi cctv dvr kyc pan aadhaar aadhar emi whatsapp gm gms kt ct carat kdm huid bis
  pooja puja aarti arti diya diyas mandir prasad ganesh laxmi lakshmi diwali deepawali dhanteras navratri rakhi holi karwachauth karva akshaya
  tijori galla dukan chai samaan saman thali chunni saree sarees sari kurta kurti dupatta lehenga bindi mehndi
  mangalsutra mangalsutras kada kadas kangan kundan polki meenakari jadau jhumka jhumkas jhumki payal payals bichhiya nath tikka maang haar chura
  hallmark hallmarked hallmarking solitaire solitaires showcases godown godowns karigar karigars lakh lakhs crore crores
  paan chowkidar peon safai jhadu pocha almirah almirahs tehsil naka chowk
`);

/** Offered first when a misspelt word is close to one of them. */
export const SHOP_WORDS: readonly string[] = [
  'bangle', 'bangles', 'bracelet', 'bracelets', 'chain', 'chains', 'customer', 'customers', 'diamond', 'diamonds', 'earring', 'earrings',
  'jewellery', 'necklace', 'necklaces', 'pendant', 'pendants', 'showroom', 'uniform', 'uniforms',
];

/** First names and surnames that start a sentence look like misspelt words. People in the app are added to these. */
export const COMMON_NAMES = words(`
  aarav abhishek aditi aditya ajay akash akshay aman amit amita anil anita anjali ankit ankita ankur anu anuj aparna arjun arti arun aruna asha ashish ashok ashwani
  babita balbir bharat bhavna bhupinder chandan chetan deepa deepak deepika dev devender dinesh divya gaurav gautam geeta gopal govind gurpreet
  hari harish harpreet hema hemant himanshu indu isha jagdish jaspreet jatin jitender jyoti kajal kamal kamla karan kavita kiran kishore komal krishan krishna kuldeep kumar kunal
  lalit lata lokesh madhu mahesh mamta manisha manish manju manoj meena meenakshi megha mohan mohit mukesh naresh naveen navin neelam neeraj neha nikhil nisha nitin
  om pankaj parveen pawan payal pradeep praveen preeti prem priya priyanka puneet pushpa radha rahul raj rajat rajesh rajiv rajni raju rakesh ram raman ramesh rani ravi ravinder reena rekha renu ritu rohan rohit
  sachin sahil sandeep sangeeta sanjay sanjeev santosh sapna sarita satish savita seema shalini shanti sharma shashi shikha shiv shivani shyam simran sita sonia sonu subhash sudha sumit sunil sunita suresh surinder sushil sushma
  tarun uma umesh usha vandana varun veena verma vijay vikas vikram vinay vineet vinod vipin virender vishal vivek yash yogesh
  singh gupta thakur chauhan negi rana mehta kaur devi bansal aggarwal agarwal goyal mittal jain joshi pandey mishra yadav saini rathore bhardwaj kashyap
  rohru solan basal shimla chandigarh mandi kullu manali hamirpur bilaspur una kangra palampur theog rampur
`);

const words1 = ["Learning", "JavaScript", "is", "fun"];

const sentence = words1.reduce((word, res) => {
  word = word + " " + res;
  return word;
}, "");

console.log(sentence);

const scores = [80, 90, 100, 70, 60];

const sum = (value, res) => {
  return value + res;
};
const avg = (value, res) => {
  return (value + res) / scores.length;
};

const calcuate = scores.reduce((sumResult, value) => {
  sumResult = sumResult + value;
  return sumResult;
}, 0);

console.log(calcuate);

const transactions = [500, -200, 300, -100, -50, 400];

const transactionsList = transactions.reduce(
  (res, value) => {
    if (value >= 0) {
      res?.income.push(value);
    } else {
      res?.expenses.push(value);
    }
    return res;
  },
  { income: [], expenses: [] }
);

console.log(transactionsList);

const products = [
  { name: "Shoes", price: 100 },
  { name: "Hat", price: 30 },
  { name: "Jacket", price: 80 },
];
const filterPrice = products.filter((product) => product.price > 50);

const fetchName = filterPrice.map((product) => product.name);
console.log(fetchName);

const words = ["apple", "banana", "cherry", "date", "egg", "fig"];

const newWords = words.reduce((res, word) => {
  let length = word.split("").length;
  res = { ...res, [length]: word };
  return res;
}, {});

console.log(newWords);

const entries = [
  ["name", "John"],
  ["age", 30],
  ["city", "New York"],
];
const entriesobject = entries.reduce((res, entry) => {
  res = { ...res, [entry[0]]: entry[1] };

  return res;
}, {});
console.log(entriesobject);

const arr = [1, [2, 3], [4, [5, 6]], 7];
// Output: [1, 2, 3, 4, 5, 6, 7]

const flattenArr = arr.reduce((res, value) => {
  function checkArray(value) {
    if (Array.isArray(value)) {
      res.push(...value);
      const newArr = []
      newArr.push(...value)

      newArr.forEach((val)=>{
        if(Array.isArray(val)){
            checkArray(val.isArray)

        }
      })
    } else {
      res.push(value);
    }
  }
  console.log(value);
  checkArray(value);

  return res;
}, []);

console.log(flattenArr);

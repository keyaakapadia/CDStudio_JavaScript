// BASIC JAVASCRIPT OPERATIONS

// console.log('Hello World');

// alert('Hello World');

// console.log(document);

// document.body.style.backgroundColor = 'red';


// CONDITIONAL STATEMENTS

// const temperature = 100;

// if (temperature < 60) {
//     document.body.style.backgroundColor = 'blue';
//     console.log('It is cold outside');
// } else if (temperature < 80) {
//     document.body.style.backgroundColor = 'orange';
//     console.log('It is warm outside');
// } else {
//     document.body.style.backgroundColor = 'red';
//     console.log('It is hot outside');
// }


// CONDITIONAL STATEMENTS USING GREATER THAN OR EQUAL TO

// const temperature2 = 50;

// if (temperature2 >= 85) {
//     document.body.style.backgroundColor = 'red';
//     console.log('It is hot outside');
// } else if (temperature2 >= 32) {
//     document.body.style.backgroundColor = 'orange';
//     console.log('It is warm outside');
// } else {
//     document.body.style.backgroundColor = 'blue';
//     console.log('It is cold outside');
// }


// LOGICAL AND: &&

// const temperature3 = 75;
// const isSunny = true;

// if (temperature3 >= 85 && isSunny) {
//     document.body.style.backgroundColor = 'red';
//     console.log('It is hot and sunny outside');
// } else if (temperature3 >= 32 && isSunny) {
//     document.body.style.backgroundColor = 'orange';
//     console.log('It is warm and sunny outside');
// }


// LOGICAL OR: ||

// const isSunny = true;
// const isSnowy = true;
// const paragraph = document.createElement('p');

// if (isSunny || isSnowy) {
//     paragraph.textContent = 'Love the weather!';
//     console.log('The weather is great');
// }

// document.body.appendChild(paragraph);


// LOGICAL NOT: !

// const isLoggedIn = false;
// const paragraph = document.createElement('p');

// if (!isLoggedIn) {
//     paragraph.textContent = 'You are not logged in';
//     console.log('Please log in to continue');
// }

// document.body.appendChild(paragraph);


// LOOPS

// WHILE LOOP

// let count = 1;

// while (count < 10) {
//     console.log(count);
//     count = count + 1;
// }


// FOR LOOP: COUNTING UP

// for (let i = 1; i <= 10; i = i + 1) {
//     console.log(i);
// }


// FOR LOOP: COUNTING DOWN

// for (let i = 10; i > 0; i--) {
//     console.log(i);
// }


// PROMPT WITH A WHILE LOOP

// let username = '';

// while (username === '') {
//     username = window.prompt('Enter your name');
// }

// console.log('Hello ' + username);


// FUNCTIONS

// function greet() {
//     console.log('Hello World');
// }

// greet();


// FUNCTION WITH A PARAMETER

// function greetUser(username) {
//     console.log('Hello ' + username);
// }

// greetUser('Keyaa');


// FUNCTION THAT RETURNS A VALUE

// function addPrices(a, b) {
//     return a + b;
// }

// const result = addPrices(6, 7);
// console.log('Total: $' + result);


// ACCESSING AN ITEM IN AN ARRAY

// const fruits = ['apple', 'banana', 'orange'];

// console.log(fruits[2]);


// ADDING ITEMS TO AN ARRAY

// const basket = ['apple', 'banana', 'orange'];

// function addFruit(fruit) {
//     basket.push(fruit);
// }

// addFruit('cherry');
// addFruit('mango');

// console.log(basket);


// OBJECTS: A PACKAGE OF DATA

// const user = {
//     name: 'Keyaa',
//     age: 21,
//     isStudent: true
// };

// console.log(user.name);
// console.log(user.age);
// console.log(user.isStudent);


// LOOPING THROUGH AN ARRAY

// const pencilCase = ['red', 'blue', 'green', 'yellow'];

// for (let i = 0; i < pencilCase.length; i++) {
//     pickColor(pencilCase[i]);
// }

// function pickColor(color) {
//     console.log('I pick ' + color);
// }


// SELECTING AND CHANGING HTML TEXT

// const paragraph = document.getElementById('myParagraph');

// function changeParagraph() {
//     paragraph.textContent = 'This is our updated paragraph';
// }

// changeParagraph();


// CHANGING TEXT WITH JAVASCRIPT

// function changeTextColorAndSize() {
//     paragraph.style.color = 'red';
//     paragraph.style.fontSize = '50px';
//     paragraph.style.lineHeight = '0.8';
// }

// changeTextColorAndSize();


// CHANGING THE BACKGROUND COLOR

// function changeBackgroundColor() {
//     document.body.style.backgroundColor = 'pink';
// }

// changeBackgroundColor();


// CLICK EVENT LISTENER

// function changeBackgroundColor() {
//     document.body.style.backgroundColor = 'purple';
// }

// document.addEventListener('click', changeBackgroundColor);


// CHANGING THE BACKGROUND COLOR OVER TIME

const colors = ['red', 'blue', 'green', 'yellow', 'pink', 'purple'];

for (let i = 0; i < colors.length; i = i + 1) {
    setTimeout(function () {
        document.body.style.backgroundColor = colors[i];
    }, i * 1000);
}
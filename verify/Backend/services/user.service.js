const userModel = require('../models/user.model');

module.exports.createUser = async ({ firstname, lastname, email, password, phone }) => {
    if (!firstname || !email || !password) {
        throw new Error('All fields are required');
    }
    return userModel.create({
        fullname: { firstname, lastname },
        email,
        phone,
        password
    });
};

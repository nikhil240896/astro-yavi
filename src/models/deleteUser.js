const mongooser = require("mongoose");
const deleteUserSchema = new mongooser.Schema({
  mobile: {
    type: String,
    required: true,
  },
  name: {
    type: String,
    default: "",
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});
const DeleteUser = mongooser.model("DeleteUser", deleteUserSchema);
module.exports = DeleteUser;

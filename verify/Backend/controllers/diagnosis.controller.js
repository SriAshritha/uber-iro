const diagnosis = require('../services/diagnosis.service');
const { SAMPLES } = require('../data/issues.catalog');

module.exports.diagnose = (req, res) => {
    const { description, issueKey } = req.body;
    res.status(200).json(diagnosis.diagnose({ description: description || '', issueKey }));
};
module.exports.issues = (req, res) => res.status(200).json(diagnosis.listIssues());
module.exports.samples = (req, res) => res.status(200).json(SAMPLES.map((s) => s.text));

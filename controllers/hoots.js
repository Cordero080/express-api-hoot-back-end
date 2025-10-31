const express = require("express");
const verifyToken = require("../middleware/verify-token.js");
const Hoot = require("../models/hoot.js");
const router = express.Router();

// MIDDLEWAAAAAAARE
// ========================================>
// Apply verifyToken middleware to all routes in this router
// Replaces the need to add verifyToken to each route
// More efficient: DRY principle - write once, applies to all routes below
router.use(verifyToken);

// HELPER FUNCTIONS
// ========================================>
// Async error handler wrapper - eliminates repetitive try-catch blocks
// Wraps async route handlers and automatically catches errors
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

// Helper function to check if user is authorized to modify a resource
// Handles both ObjectId (.equals) and string (.toString) comparisons
// More efficient: Reusable logic instead of repeating authorization checks
const checkAuthorization = (resource, userId) => {
  return resource.author.equals
    ? resource.author.equals(userId)
    : resource.author.toString() === userId;
};

// Global error handler for this router
//  Receives errors from asyncHandler and other middleware
// Sends a formatted JSON response of an error message to the client
const errorHandler = (err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({
    error: err.message || "Internal server error",
  });
};

// HOOT 🦉 ROUTES
// ========================================>

// POST /hoots - Create a new hoot
router.post(
  "/",
  asyncHandler(async (req, res) => {
    // Assign the authenticated user as the author
    req.body.author = req.user._id;
    const hoot = await Hoot.create(req.body);
    // Attach full user object to response (not just ID)
    hoot._doc.author = req.user;
    res.status(201).json(hoot);
  })
);

// GET /hoots - Get all hoots
router.get(
  "/",
  asyncHandler(async (req, res) => {
    // Find all hoots, populate author details, sort by newest first
    const hoots = await Hoot.find({})
      .populate("author")
      .sort({ createdAt: "desc" });
    res.status(200).json(hoots);
  })
);

// GET /hoots/:hootId - Show a single hoot by ID
router.get(
  "/:hootId",
  asyncHandler(async (req, res) => {
    // Populate both hoot author and all comment authors
    const hoot = await Hoot.findById(req.params.hootId).populate([
      "author",
      "comments.author",
    ]);
    res.status(200).json(hoot);
  })
);

// PUT /hoots/:hootId - Update a hoot
router.put(
  "/:hootId",
  asyncHandler(async (req, res) => {
    // Find the hoot to verify ownership
    const hoot = await Hoot.findById(req.params.hootId);

    // Check if current user is the author (using helper function)
    if (!checkAuthorization(hoot, req.user._id)) {
      return res.status(403).send("You're not allowed to do that!");
    }

    // Update the hoot with new data
    const updatedHoot = await Hoot.findByIdAndUpdate(
      req.params.hootId,
      req.body,
      { new: true } // Return updated document
    );

    // Attach full user object to response
    updatedHoot._doc.author = req.user;

    res.status(200).json(updatedHoot);
  })
);

// DELETE /hoots/:hootId - Delete a hoot
router.delete(
  "/:hootId",
  asyncHandler(async (req, res) => {
    // Find the hoot to verify ownership
    const hoot = await Hoot.findById(req.params.hootId);

    // Check if current user is the author (using helper function)
    if (!checkAuthorization(hoot, req.user._id)) {
      return res.status(403).send("You're not allowed to do that!");
    }

    // Delete the hoot
    const deletedHoot = await Hoot.findByIdAndDelete(req.params.hootId);
    res.status(200).json(deletedHoot);
  })
);

// COMMENT ROUTES (nested under hoots)
// ========================================>

// POST /hoots/:hootId/comments - Create a comment on a hoot
//(Don't forget the "s" when referring to comments)
router.post(
  "/:hootId/comments",
  asyncHandler(async (req, res) => {
    // Assign the authenticated user as the comment author
    req.body.author = req.user._id;
    // Find the parent hoot
    const hoot = await Hoot.findById(req.params.hootId);
    // Add comment to hoot's comments array
    hoot.comments.push(req.body);
    await hoot.save();

    // Get the newly created comment (last item in array)
    const newComment = hoot.comments[hoot.comments.length - 1];

    // Attach full user object to response
    newComment._doc.author = req.user;

    res.status(201).json(newComment);
  })
);

// PUT /hoots/:hootId/comments/:commentId - Update a comment
router.put(
  "/:hootId/comments/:commentId",
  asyncHandler(async (req, res) => {
    // Find the parent hoot
    const hoot = await Hoot.findById(req.params.hootId);
    // Find the specific comment within the hoot
    const comment = hoot.comments.id(req.params.commentId);

    // Check if current user is the comment author (using helper function)
    if (!checkAuthorization(comment, req.user._id)) {
      return res
        .status(403)
        .json({ message: "You are not authorized to edit this comment" });
    }

    // Update the comment text
    comment.text = req.body.text;
    await hoot.save();
    res.status(200).json({ message: "Comment updated successfully" });
  })
);

// DELETE /hoots/:hootId/comments/:commentId - Delete a comment
router.delete(
  "/:hootId/comments/:commentId",
  asyncHandler(async (req, res) => {
    // Find the parent hoot
    const hoot = await Hoot.findById(req.params.hootId);
    // Find the specific comment within the hoot
    const comment = hoot.comments.id(req.params.commentId);

    // Check if current user is the comment author (using helper function)
    if (!checkAuthorization(comment, req.user._id)) {
      return res
        .status(403)
        .json({ message: "You are not authorized to edit this comment" });
    }

    // Remove the comment from the array
    hoot.comments.remove({ _id: req.params.commentId });
    await hoot.save();
    res.status(200).json({ message: "Comment deleted successfully" });
  })
);

// Apply error handler at the end
router.use(errorHandler);

module.exports = router;

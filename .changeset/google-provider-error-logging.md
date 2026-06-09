---
"@evolutese/runtime": patch
---

Fix GoogleProvider empty response error: log finishReason and safetyRatings for diagnosis, surface text() errors instead of silencing them, and serialize Error objects correctly in catch block.

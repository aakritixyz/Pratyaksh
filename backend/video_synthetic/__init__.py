"""Independent checks for fully synthetic video.

These checks intentionally do not share scores or verdicts with the image UFD or
face-sequence manipulation branches.
"""

from .policy import classify_score
from .service import SyntheticVideoService

__all__ = ["SyntheticVideoService", "classify_score"]

"""Decision-budget and metric checks for the classifier training pipeline."""
import sys, unittest
from pathlib import Path
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from evaluation.train_dda_openfake_head import cutoff_at_false_alarm_budget,metrics

class TrainingDecisionTests(unittest.TestCase):
    def test_tied_genuine_scores_do_not_exceed_false_alarm_budget(self):
        labels=np.array([0]*20+[1]*20)
        scores=np.array([.9]*5+[.2]*15+[.95]*20)
        cutoff=cutoff_at_false_alarm_budget(labels,scores)
        self.assertLessEqual(sum(scores[:20]>=cutoff),2)
        self.assertEqual(sum(scores[20:]>=cutoff),20)

    def test_metrics_distinguish_false_alarms_and_missed_generated_images(self):
        result=metrics([0,0,1,1],[.1,.8,.2,.9],.5)
        self.assertEqual((result['tp'],result['tn'],result['fp'],result['fn']),(1,1,1,1))
        self.assertEqual(result['accuracy'],.5)
        self.assertEqual(result['recall_synthetic'],.5)
        self.assertEqual(result['false_alarm_rate'],.5)
        self.assertLess(result['accuracy_wilson_95'][0],.5)
        self.assertGreater(result['accuracy_wilson_95'][1],.5)

if __name__=='__main__':unittest.main()
